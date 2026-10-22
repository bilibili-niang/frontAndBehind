/**
 * TG 频道抓取服务（2026-10-22 自 job 下沉解耦）：
 * TelegramChannelJob（cron）与工作流 telegramChannelPull 节点共用同一实现，
 * 消除两侧逐字复制的「拉取→解析→游标增量→入库」循环（约 40 行 × 2）。
 * 口径演进只改本文件。
 */
import { requestWithTimeout } from '@/utils/httpFetch'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'
import CronConfigRepository from '@/repository/CronConfigRepository'
import { buildSignedHeaders } from '@/service/Share/MetaProvider/proxySigner'
import { info as logInfo, debug as logDebug, warn as logWarn } from '@/config/log4j'

const cronConfigRepo = new CronConfigRepository()

/** 抓取基址:可变配置走 cron_config(铁律 §8.1,运行时可改免重启)。
 *  键 telegramChannelMirror:生产配 CF Worker 反代基址(如 https://tg.fight4beauty.com);
 *  默认 https://t.me 供 dev/代理环境。国内直连 t.me 被墙,生产不配反代本任务会持续失败(不污染数据) */
export const MIRROR_BASE_KEY = 'telegramChannelMirror'
export const MIRROR_BASE_DEFAULT = 'https://t.me'
export const FETCH_TIMEOUT_MS = 20_000
/** 游标键前缀:cron_config `telegramChannelCursor:<channel>` */
export const CURSOR_PREFIX = 'telegramChannelCursor:'

export interface TgMessage {
  id: number
  text: string
}

export interface ParsedResource {
  name: string | null
  links: Array<{ platform: string; url: string }>
  code: string | null
}

/** 解析 t.me/s/ 页面:按 data-post 分块 → 提取消息文本 → 剥标签 */
export function parseChannelPage(html: string, channel: string): TgMessage[] {
  const blocks = html.split(new RegExp(`data-post="${channel}/(\\d+)"`))
  const messages: TgMessage[] = []
  for (let i = 1; i < blocks.length; i += 2) {
    const id = Number(blocks[i])
    const chunk = blocks[i + 1] ?? ''
    const m = chunk.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)
    if (!m || !Number.isFinite(id)) continue
    const text = m[1]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim()
    if (text) messages.push({ id, text })
  }
  return messages
}

/** 非法资源名：纯日期（频道每日目录帖）或泛分类词——此类消息的链接属于目录列出的作品，
 * 挂在日期/泛词标题下入库即脏数据（2026-10-12 存量实证：日期标题 9 条全部 TMDB not_found） */
const INVALID_NAME_RE = /^\d{4}年\d{1,2}月\d{1,2}日?$/
const INVALID_NAME_WORDS = new Set(['电视剧', '电影', '动漫', '综艺', '短剧', '影视', '剧集', '资源', '合集'])

/** 消息 → 结构化资源(名称 / 多平台链接 / 提取码) */
export function parseResource(text: string): ParsedResource | null {
  const name = text.match(/名称[：:]\s*(.+?)(?:\n|$)/)?.[1]?.trim() ?? null
  const links = [...text.matchAll(/(阿里|夸克|百度|迅雷|天翼|UC)[：:]?\s*(https?:\/\/\S+)/g)].map((mm) => ({
    platform: mm[1],
    url: mm[2],
  }))
  const code = text.match(/(?:提取码|密码|访问码)[：:]\s*([a-zA-Z0-9]{4})/)?.[1] ?? null
  if (!links.length) return null
  if (name && (INVALID_NAME_RE.test(name) || INVALID_NAME_WORDS.has(name))) return null
  return { name, links, code }
}

export interface ChannelPullStat {
  channel: string
  fetched: number
  parsed: number
  created: number
  skipped: number
  cursor: number
}

export interface PullChannelsResult {
  stats: ChannelPullStat[]
  hadError: boolean
  totalCreated: number
}

/**
 * 逐频道抓取增量并入库（job 与工作流节点的唯一实现）。
 * @param channels 频道 username 列表（不含 @）
 * @param jobId   入库管线溯源口径（cron 用 logId，工作流用 workflow:<runId>）
 */
export async function pullChannels(options: {
  channels: string[]
  jobId: string
  logPrefix?: string
}): Promise<PullChannelsResult> {
  const { channels, jobId, logPrefix = 'TelegramChannel' } = options
  const stats: ChannelPullStat[] = []
  let hadError = false

  const mirrorBase = String(
    (await cronConfigRepo.getJson<string>(MIRROR_BASE_KEY, MIRROR_BASE_DEFAULT)) ?? MIRROR_BASE_DEFAULT,
  ).replace(/\/$/, '')
  logInfo(`[${logPrefix}] 本轮 mirror=${mirrorBase} 频道=${channels.join(',')}`)
  for (const channel of channels) {
    try {
      // 反代需 HMAC 签名(proxySigner:fight4beauty.com 域自动签名,密钥 cron_config proxy_secret)
      // 注意:host 参数须传完整 URL(isReverseProxyHost 内部会 new URL 解析 hostname)
      const signedHeaders = await buildSignedHeaders('GET', mirrorBase, `/s/${channel}`, {})
      // 签名诊断为反代排查用的临时日志，降 debug（每轮×每频道一条 info 曾持续灌库）
      logDebug(`[${logPrefix}] ${channel} 签名诊断 ts=${signedHeaders['X-Proxy-Timestamp']} sig8=${String(signedHeaders['X-Proxy-Signature']).slice(0, 12)} path=/s/${channel}`)
      const res = await requestWithTimeout(
        `${mirrorBase}/s/${channel}`,
        { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0', 'accept-language': 'zh-CN,zh;q=0.9', ...signedHeaders } },
        FETCH_TIMEOUT_MS,
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const html = await res.text()
      const messages = parseChannelPage(html, channel)
      const cursorKey = `${CURSOR_PREFIX}${channel}`
      const cursor = Number((await cronConfigRepo.getJson<number>(cursorKey, 0)) ?? 0)
      const fresh = messages.filter((m) => m.id > cursor).sort((a, b) => a.id - b.id)

      let created = 0
      let skipped = 0
      for (const msg of fresh) {
        const parsed = parseResource(msg.text)
        if (!parsed) { skipped++; continue }
        for (const link of parsed.links) {
          try {
            const { created: isCreated } = await panCrawlService.persistResource(
              jobId,
              parsed.name ?? channel,
              parsed.name ?? channel,
              {
                url: link.url,
                extractCode: parsed.code,
                source: 'telegram',
                searchTitle: parsed.name ?? msg.text.slice(0, 60),
              },
            )
            if (isCreated) created++
          } catch (e) {
            // 单链接失败不阻断本频道(验活网络抖动等),记 warn 继续
            logWarn(`[${logPrefix}] ${channel}#${msg.id} 链接入库失败 ${link.url}: ${(e as Error).message?.slice(0, 80)}`)
          }
        }
      }
      const newCursor = fresh.length ? fresh[fresh.length - 1].id : cursor
      if (newCursor > cursor) await cronConfigRepo.setJson(cursorKey, newCursor, `TG 频道 ${channel} 抓取游标`)
      stats.push({ channel, fetched: messages.length, parsed: fresh.length, created, skipped, cursor: newCursor })
      logInfo(`[${logPrefix}] ${channel}: 页面 ${messages.length} 条,增量 ${fresh.length},入库 ${created},跳过 ${skipped},游标→${newCursor}`)
    } catch (e) {
      hadError = true
      logWarn(`[${logPrefix}] ${channel} 抓取失败: ${(e as Error).message?.slice(0, 120)}`)
      stats.push({ channel, fetched: -1, parsed: -1, created: -1, skipped: -1, cursor: -1 })
    }
  }

  const okRows = stats.filter((s) => s.fetched >= 0)
  const totalCreated = okRows.reduce((sum, s) => sum + s.created, 0)
  return { stats, hadError, totalCreated }
}
