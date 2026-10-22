/**
 * TG 网盘频道抓取任务(telegramChannel,2026-10-11)
 *
 * 定期抓取公开频道的网页版 t.me/s/<username>(无需登录/MTProto/代理——国内直连 t.me
 * 被墙,生产走 CF Worker 反代:TG_MIRROR_BASE 配反代基址,默认 https://t.me 供 dev/代理环境),
 * 解析网盘发布消息(「名称:/阿里:/夸克:/提取码:」结构),增量(游标=cron_config
 * `telegramChannelCursor:<channel>`,每频道最后处理的消息 id)喂入 panCrawl 入库管线
 * persistResource——自带 urlHash 去重 + 验活(码拒自动降级复测)+ 建树/item 管线衔接。
 *
 * 页面解析:t.me/s/ 为服务端渲染 HTML,消息块以 data-post="<channel>/<id>" 分界,
 * 文本在 .tgme_widget_message_text 内;无 DOM 依赖,正则分块 + 剥标签。
 */
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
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

interface TgMessage {
  id: number
  text: string
}

interface ParsedResource {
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

export class TelegramChannelJob extends BaseJob {
  name = 'TG 网盘频道抓取'
  type = 'telegramChannel'
  description =
    '抓取公开频道网页版(t.me/s/)的网盘发布消息,增量解析名称/链接/提取码并入库' +
    '(走 panCrawl persistResource:去重+验活+建树/item 管线衔接)。' +
    '国内直连 t.me 被墙:生产需配 TG_MIRROR_BASE 指向 CF Worker 反代,否则本任务持续失败(不污染数据)'

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        {
          key: 'channels',
          label: '频道 username 列表(逗号分隔,不含 @)',
          type: 'textarea',
          default: 'Netdisk_Movies,Aliyun_4K_Movies',
        },
      ],
    }
  }

  async execute(config: any, context: JobContext): Promise<JobResult> {
    const channels = String(config?.channels || 'Netdisk_Movies,Aliyun_4K_Movies')
      .split(',')
      .map((c: string) => c.trim().replace(/^@/, ''))
      .filter(Boolean)

    const stats: Array<{ channel: string; fetched: number; parsed: number; created: number; skipped: number; cursor: number }> = []
    let hadError = false

    const mirrorBase = String(
      (await cronConfigRepo.getJson<string>(MIRROR_BASE_KEY, MIRROR_BASE_DEFAULT)) ?? MIRROR_BASE_DEFAULT,
    ).replace(/\/$/, '')
    logInfo(`[TelegramChannelJob] 本轮 mirror=${mirrorBase} 频道=${channels.join(',')}`)
    for (const channel of channels) {
      try {
        // 反代需 HMAC 签名(proxySigner:fight4beauty.com 域自动签名,密钥 cron_config proxy_secret)
        // 注意:host 参数须传完整 URL(isReverseProxyHost 内部会 new URL 解析 hostname)
        const signedHeaders = await buildSignedHeaders('GET', mirrorBase, `/s/${channel}`, {})
        // 签名诊断为反代排查用的临时日志，降 debug（每轮×每频道一条 info 曾持续灌库）
        logDebug(`[TelegramChannelJob] ${channel} 签名诊断 ts=${signedHeaders['X-Proxy-Timestamp']} sig8=${String(signedHeaders['X-Proxy-Signature']).slice(0, 12)} path=/s/${channel}`)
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
                context.jobId,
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
              logWarn(`[TelegramChannelJob] ${channel}#${msg.id} 链接入库失败 ${link.url}: ${(e as Error).message?.slice(0, 80)}`)
            }
          }
        }
        const newCursor = fresh.length ? fresh[fresh.length - 1].id : cursor
        if (newCursor > cursor) await cronConfigRepo.setJson(cursorKey, newCursor, `TG 频道 ${channel} 抓取游标`)
        stats.push({ channel, fetched: messages.length, parsed: fresh.length, created, skipped, cursor: newCursor })
        logInfo(`[TelegramChannelJob] ${channel}: 页面 ${messages.length} 条,增量 ${fresh.length},入库 ${created},跳过 ${skipped},游标→${newCursor}`)
      } catch (e) {
        hadError = true
        logWarn(`[TelegramChannelJob] ${channel} 抓取失败: ${(e as Error).message?.slice(0, 120)}`)
        stats.push({ channel, fetched: -1, parsed: -1, created: -1, skipped: -1, cursor: -1 })
      }
    }

    const okRows = stats.filter((s) => s.fetched >= 0)
    const totalCreated = okRows.reduce((sum, s) => sum + s.created, 0)
    return {
      success: !hadError && okRows.length === channels.length,
      message: hadError
        ? `部分频道失败:${stats.map((s) => `${s.channel}=${s.fetched < 0 ? '失败' : `入库${s.created}`}`).join(',')};本轮入库 ${totalCreated} 条`
        : `全部频道抓取完成,本轮入库 ${totalCreated} 条(${stats.map((s) => `${s.channel}:${s.created}`).join(',')})`,
      data: { stats },
    }
  }
}
