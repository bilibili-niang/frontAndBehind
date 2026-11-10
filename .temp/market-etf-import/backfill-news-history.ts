/**
 * 历史新闻回溯采集（2026-11-10 观察样本积累——事件侧补全）
 *
 * 口径（用户拍板求稳求长远，2026-11-10）：
 * - direction 统一标 pan_market（与全市场 ETF 方向对齐；归因脚本按日期全取新闻，不看 direction）
 * - 回溯深度：**渐进式**——参数指定本次回溯天数（缺省 7），游标翻到「now - N 天」即停；
 *   幂等落库（uk: source+title+publishedAt），后续想扩深直接传更大天数接着跑，已采日子不重复
 * - 绝对下限 2026-07-28（行情最早日，再往前无行情可对照），即使传更大天数也不会越过
 * - 限速 3.5s/页 + 失败退避（cls 当日软限流教训：errno=0 但数据空），连续 6 次空页/失败中止
 *
 * 落库 market_news（uk: source+title+publishedAt 幂等，INSERT IGNORE）。
 * 时间口径：连接 timezone '+08:00'，库内存北京墙钟时间（§8.1 时区铁律）。
 *
 * 运行（N = 本次回溯天数）：
 * cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\backfill-news-history.ts [N=7]
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const appDir = 'Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend'
const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)
const appRequire = createRequire(path.join(appDir, 'package.json'))

const PAGE_SIZE = 50
const PAGE_INTERVAL_MS = 3500
const RETRY_BACKOFF_MS = 15000
const MAX_RETRY = 5
const MAX_EMPTY_STREAK = 6
/** 绝对下限：2026-07-28 00:00:00 北京时间（行情最早日） */
const HARD_START_TS = Math.floor(new Date('2026-07-28T00:00:00.000+08:00').getTime() / 1000)
/** 本次回溯天数（参数 1，缺省 7）：游标翻到 now - N 天即停 */
const BACK_DAYS = Math.max(1, Number(process.argv[2]) || 7)
const STOP_TS = Math.max(HARD_START_TS, Math.floor(Date.now() / 1000) - BACK_DAYS * 86400)
const DIRECTION = 'pan_market'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function main() {
  const mysql = appRequire('mysql2/promise')
  const cls = appRequire('Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend\\src\\service\\Workflow\\utils\\marketParsers\\cls.ts')

  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT),
    user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME,
    timezone: '+08:00'
  })

  const [before] = await conn.execute('SELECT COUNT(*) AS n, MIN(publishedAt) AS oldest FROM market_news WHERE source = ?', ['cls'])
  console.log('起始状态:', (before as any[])[0])
  console.log(`本次回溯 ${BACK_DAYS} 天（翻到 ${new Date(STOP_TS * 1000).toISOString().slice(0, 10)} 即停）`)

  let cursor = Math.floor(Date.now() / 1000)
  let emptyStreak = 0
  let totalInserted = 0
  let totalSeen = 0
  const dayStat = new Map<string, number>()

  while (true) {
    let list: any[] = []
    let fatal = false
    for (let attempt = 1; attempt <= MAX_RETRY; attempt++) {
      try {
        const body = await cls.fetchClsNews(PAGE_SIZE, '', cursor)
        if (body?.errno !== 0) throw new Error(`errno=${body?.errno} ${body?.msg ?? ''}`)
        const roll = body?.data?.roll_data
        list = Array.isArray(roll) ? roll : []
        emptyStreak = 0
        break
      } catch (e) {
        const msg = String((e as any)?.message ?? e).slice(0, 120)
        if (attempt === MAX_RETRY) {
          console.log(`[游标 ${new Date(cursor * 1000).toISOString()}] 连续 ${MAX_RETRY} 次失败: ${msg}，中止`)
          fatal = true
        } else {
          console.log(`[游标 ${new Date(cursor * 1000).toISOString()}] 第 ${attempt} 次失败: ${msg}，退避 ${RETRY_BACKOFF_MS / 1000}s 重试`)
          await sleep(RETRY_BACKOFF_MS)
        }
      }
    }
    if (fatal) break

    if (list.length === 0) {
      emptyStreak++
      console.log(`[游标 ${new Date(cursor * 1000).toISOString()}] 空页（连续第 ${emptyStreak} 次）`)
      if (emptyStreak >= MAX_EMPTY_STREAK) {
        console.log('连续空页达到上限，判定到达历史尽头（或限流未解），中止')
        break
      }
      await sleep(PAGE_INTERVAL_MS)
      continue
    }

    // 逐条幂等落库
    let inserted = 0
    for (const it of list) {
      const news = cls.parseClsRoll({ errno: 0, data: { roll_data: [it] } }, { direction: DIRECTION })[0]
      if (!news?.title) continue
      const [r] = await conn.execute(
        `INSERT IGNORE INTO market_news (direction, source, title, summary, url, publishedAt, multiSourceConfirmed, extra, createdAt, updatedAt)
         VALUES (?, 'cls', ?, ?, ?, ?, 0, ?, NOW(), NOW())`,
        [DIRECTION, news.title, news.summary, news.url, news.publishedAt, JSON.stringify(news.extra ?? {})]
      )
      inserted += (r as any).affectedRows ?? 0
    }
    totalInserted += inserted
    totalSeen += list.length

    const oldest = Math.min(...list.map((x: any) => Number(x.ctime) || 0))
    const oldestDay = new Date(oldest * 1000).toISOString().slice(0, 10)
    dayStat.set(oldestDay, (dayStat.get(oldestDay) ?? 0) + list.length)
    console.log(`[游标 ${new Date(cursor * 1000).toISOString()}] 拉到 ${list.length} 条，新入库 ${inserted}，最旧 ${oldestDay}`)

    if (oldest < STOP_TS) {
      console.log(`游标已越过本次下限 ${new Date(STOP_TS * 1000).toISOString().slice(0, 10)}，采集完成`)
      break
    }
    cursor = oldest
    await sleep(PAGE_INTERVAL_MS)
  }

  const [after] = await conn.execute('SELECT COUNT(*) AS n, MIN(publishedAt) AS oldest FROM market_news WHERE source = ?', ['cls'])
  console.log('\n结束状态:', (after as any[])[0])
  console.log(`本次共拉到 ${totalSeen} 条，实际新入库 ${totalInserted} 条`)
  await conn.end()
}

main().catch(e => { console.error('失败:', e.message); process.exit(1) })
