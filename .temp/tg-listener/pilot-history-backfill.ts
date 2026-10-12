/**
 * TG 频道历史回补 · 试点(2026-10-12,用户拍板「先试点 200 条」)
 *
 * 目的:经 CF 反代用 t.me/s/<channel>?before=<id> 向回翻页,把「游标之前」的历史消息
 * 喂入 panCrawlService.persistResource 入库管线(urlHash 去重 + 验活拦截),实测老链接
 * 存活率与实际入库量,为是否放量全量回补提供数据。
 *
 * 运行器:**必须 ts-node,不能 tsx**——tsx(esbuild)不产 emitDecoratorMetadata,
 * import ORM 模型链必炸(`Specified type of property 'configValue' cannot be
 * automatically resolved`,见 .docs/10-11/TG网盘频道监听任务交接文档.md 坑4)。
 * 另:应用 '@/' 别名靠 module-alias 运行时注册(main.ts 入口),脚本必须先 addAliases。
 * **且必须复制到 app 根目录执行**:脚本留在 .temp 原地运行时,跨目录引入会分裂模型
 * 注册宇宙(同一 Share.ts 出现两个类实例,sequelize 只初始化了 '@/' 别名宇宙那份,
 * INSERT 全部报 `Field 'id' doesn't have a default value`——2026-10-12 实测,矩阵
 * 探针定位;app 根目录内 './src' 引入则完全正常)。本文件用 './src' 引入即为此设计。
 *
 * 边界与安全:
 *  - 只读 cron_config 的 mirror 键;**绝不写 telegramChannelCursor:*(游标归正向 job 所有)**
 *  - 每频道回补 TARGET 条带链接消息,翻页不超过 MAX_PAGES 页
 *  - 与正向 job 天然安全:正向只看 id>游标,本脚本只看 id<游标;重叠部分 urlHash 去重兜底
 *  - 统计口径:created=新入库活链 / dup=urlHash 已存在跳过 / dropped=验活判死被闸门丢弃
 *
 * 用法(backend/apps/crossPlatformBackend 目录下):
 *   cp ../../../.temp/tg-listener/pilot-history-backfill.ts ./.tmp-pilot.ts
 *   npx ts-node --transpile-only --compiler-options '{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' ./.tmp-pilot.ts
 *   rm ./.tmp-pilot.ts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const CHANNELS: Array<{ channel: string; cursor: number; target: number }> = [
  { channel: 'Netdisk_Movies', cursor: 5481, target: 100 },
  { channel: 'Aliyun_4K_Movies', cursor: 64061, target: 100 },
]
const MAX_PAGES = 12
const PAGE_SLEEP_MS = 1500

const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)

interface TgMessage { id: number; text: string }
interface ParsedResource { name: string | null; links: Array<{ platform: string; url: string }>; code: string | null }

// 解析逻辑与 telegramChannel.job.ts 保持同步(该文件函数未导出,复制于此)
function parseChannelPage(html: string, channel: string): TgMessage[] {
  const blocks = html.split(new RegExp(`data-post="${channel}/(\\d+)"`))
  const messages: TgMessage[] = []
  for (let i = 1; i < blocks.length; i += 2) {
    const id = Number(blocks[i])
    const chunk = blocks[i + 1] ?? ''
    const m = chunk.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)
    if (!m || !Number.isFinite(id)) continue
    const text = m[1]
      .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
    if (text) messages.push({ id, text })
  }
  return messages
}

function parseResource(text: string): ParsedResource | null {
  const name = text.match(/名称[：:]\s*(.+?)(?:\n|$)/)?.[1]?.trim() ?? null
  const links = [...text.matchAll(/(阿里|夸克|百度|迅雷|天翼|UC)[：:]?\s*(https?:\/\/\S+)/g)].map((mm) => ({ platform: mm[1], url: mm[2] }))
  const code = text.match(/(?:提取码|密码|访问码)[：:]\s*([a-zA-Z0-9]{4})/)?.[1] ?? null
  if (!links.length) return null
  return { name, links, code }
}

async function main() {
  // '@/' 别名运行时注册(照 main.ts 的 addAliases;动态引入前必须先注册)
  requireFromApp('module-alias').addAliases({ '@': process.cwd() + '/src' })

  // 本脚本按设计被复制到 app 根目录执行,故用 './src' 引入(与探针验证过的形态一致)
  const dbMod: any = await import('./src/config/db')
  const db = dbMod.default ?? dbMod
  // 关键修复:脚本进程里模型初始化不完整(库外懒加载的模型未被 sequelize 实例绑定),
  // 不重绑则 share/tmdb_meta_cache/app_log 全部 INSERT 报 Field 'id' doesn't have a default value
  await db.addModels(Object.values(db.models))
  log(`addModels 完成(${Object.keys(db.models).length} 个模型)`)

  // 阶段金丝雀:定位模型失效发生的确切阶段(create+destroy 即焚)
  const canary = async (phase: string) => {
    try {
      const fresh = 'canary-' + Date.now()
      const s = await (panCrawlService as any).shareRepo.create({ userId: 'probe', title: '金丝雀', url: 'https://probe.example/' + fresh, urlHash: fresh, platform: 'QUARK', status: 0, source: 'telegram' })
      await s.destroy({ force: true })
      log(`金丝雀[${phase}] OK`)
    } catch (e: any) { log(`金丝雀[${phase}] FAIL: ${e?.message?.slice(0, 60)}`) }
  }
  // PanCrawl 服务先引入(金丝雀依赖其仓库;同时验证引入动作本身不破坏模型)
  const panMod: any = await import('./src/service/PanCrawl/PanCrawlService')
  const panCrawlService = panMod.panCrawlService
  await canary('PanCrawl引入后')
  const [cfgRows] = (await db.query(
    "SELECT configKey, configValue FROM cron_config WHERE configKey IN ('telegramChannelMirror','proxy_secret')"
  )) as any[]
  const cfg = Object.fromEntries(cfgRows.map((r: any) => {
    let v = r.configValue
    try { v = JSON.parse(v) } catch { /* 裸字符串原样用 */ }
    return [r.configKey, v]
  }))
  const MIRROR_BASE = String(cfg.telegramChannelMirror || '').replace(/\/$/, '')
  const SECRET = String(cfg.proxy_secret || '')
  await canary('读配置后')
  if (!MIRROR_BASE.startsWith('https://tg.fight4beauty.com') || !SECRET) {
    throw new Error(`配置异常: mirror=${MIRROR_BASE} secret=${SECRET ? '有' : '无'}(防直连 t.me 被墙,强制中止)`)
  }
  log(`mirror=${MIRROR_BASE} secret=${SECRET.slice(0, 8)}…`)

  function sign(path: string, query: Record<string, string>): Record<string, string> {
    const ts = String(Date.now())
    const sorted = Object.entries(query).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&')
    const sig = requireFromApp('crypto').createHmac('sha256', SECRET).update(`GET|${path}|${sorted}|${ts}`).digest('hex')
    return { 'X-Proxy-Timestamp': ts, 'X-Proxy-Signature': sig }
  }

  async function fetchPage(channel: string, before: number): Promise<TgMessage[]> {
    const path = `/s/${channel}`
    const qs = `before=${before}`
    const res = await fetch(`${MIRROR_BASE}${path}?${qs}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0', 'accept-language': 'zh-CN,zh;q=0.9', ...sign(path, { before: String(before) }) },
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return parseChannelPage(await res.text(), channel)
  }

  async function fetchPageRetry(channel: string, before: number): Promise<TgMessage[] | null> {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try { return await fetchPage(channel, before) } catch (e: any) {
        log(`  ⚠ 翻页 before=${before} 第 ${attempt} 次失败: ${e?.message?.slice(0, 80)}`)
        await new Promise((r) => setTimeout(r, 5_000 * attempt))
      }
    }
    return null
  }

  const summary: any = {}
  for (const { channel, cursor, target } of CHANNELS) {
    log(`── ${channel} 游标=${cursor} 目标 ${target} 条带链接消息 ──`)
    if (channel === 'Aliyun_4K_Movies') await canary('首页抓取后')
    const collected: TgMessage[] = []
    let before = cursor
    let pages = 0
    while (collected.filter((m) => parseResource(m.text)).length < target && pages < MAX_PAGES) {
      const msgs = await fetchPageRetry(channel, before)
      pages++
      if (!msgs || !msgs.length) { log(`  第 ${pages} 页(before=${before}) 空或重试耗尽,停止`); break }
      const fresh = msgs.filter((m) => m.id < cursor && !collected.some((c) => c.id === m.id))
      collected.push(...fresh)
      const minId = Math.min(...msgs.map((m) => m.id))
      log(`  第 ${pages} 页 before=${before}: 消息 ${msgs.length} 条(id ${minId}~${Math.max(...msgs.map((m) => m.id))}),累计 ${collected.length}`)
      before = minId
      await new Promise((r) => setTimeout(r, PAGE_SLEEP_MS))
    }

    const stats = { messages: collected.length, shareMsgs: 0, links: 0, created: 0, dup: 0, dropped: 0 }
    const sorted = [...collected].sort((a, b) => a.id - b.id)
    for (const msg of sorted) {
      const parsed = parseResource(msg.text)
      if (!parsed) continue
      stats.shareMsgs++
      for (const link of parsed.links) {
        stats.links++
        try {
          const { share, created } = await panCrawlService.persistResource(
            'pilot-history-backfill',
            parsed.name ?? channel,
            parsed.name ?? channel,
            { url: link.url, extractCode: parsed.code, source: 'telegram', searchTitle: parsed.name ?? msg.text.slice(0, 60) },
          )
          if (created) stats.created++
          else if (share) stats.dup++
          else stats.dropped++
        } catch (e: any) {
          stats.dropped++
          log(`  ⚠ ${channel}#${msg.id} ${link.url} 入库异常: ${e?.message?.slice(0, 80)}`)
        }
      }
      if (stats.shareMsgs % 20 === 0) {
        log(`  进度 ${stats.shareMsgs} 消息 / ${stats.links} 链接: 新入库 ${stats.created} 重复 ${stats.dup} 丢弃 ${stats.dropped}`)
      }
    }
    summary[channel] = { ...stats, pages, depthReached: before }
    log(`✓ ${channel} 完成: 翻 ${pages} 页到深度 id=${before},${stats.messages} 消息 / ${stats.shareMsgs} 带链接 / ${stats.links} 链接 → 新入库 ${stats.created},重复跳过 ${stats.dup},验活丢弃 ${stats.dropped}`)
  }

  log(`全部完成,用时 ${((Date.now() - t0) / 60000).toFixed(1)} 分钟`)
  console.log('SUMMARY=' + JSON.stringify(summary))
}

main()
  .then(() => process.exit(0))
  .catch((e) => { console.error('FATAL', e); process.exit(1) })
