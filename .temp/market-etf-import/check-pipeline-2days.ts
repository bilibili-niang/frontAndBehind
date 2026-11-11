/**
 * 链路核查：昨天~今天（11-10 ~ 11-11）市场情报数据流是否闭环
 *
 * 核查五段：
 *  1. market_news          新闻采集（事件分析输入侧）——按日/方向统计
 *  2. market_event_impact  LLM 事件判定落库（输出侧）——按日/级别统计
 *  3. market_outlook       am/pm 研判行 + actualChangePct/hit 回填状态（验证 16:30 回填 job 是否执行）
 *  4. workflow_run         近两天工作流运行（定义/状态/失败）——看哪条链跑了、哪条断了
 *  5. cron_config          异动/事件邮件去重键（market_anomaly_alerts:{date} / market_event_alerts:{date}）——邮件触发痕迹
 *
 * 运行：cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\check-pipeline-2days.ts
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const appDir = 'Z:\\frontAndBehind\\backend\\apps\\crossPlatformBackend'
const envFile = process.argv[2] || '.env' // 缺省 .env（admin_project=线上库口径）
const envText = readFileSync(path.join(appDir, envFile), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => /^[A-Za-z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
)
const appRequire = createRequire(path.join(appDir, 'package.json'))

async function main() {
  const mysql = appRequire('mysql2/promise')
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT),
    user: env.USER_NAME || env.DATABASE_USER, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME
  })
  console.log(`[连接] ${envFile} → ${env.DATABASE_NAME}@${env.DATABASE_HOST}:${env.DATABASE_PORT}`)
  const D1 = '2026-11-10', D2 = '2026-11-11'

  // 1. 新闻采集（输入侧）
  const [news] = await conn.execute(
    `SELECT DATE_FORMAT(publishedAt, '%Y-%m-%d') AS day, direction, source, COUNT(*) AS n
     FROM market_news WHERE publishedAt >= ? AND publishedAt < DATE_ADD(?, INTERVAL 1 DAY)
     GROUP BY day, direction, source ORDER BY day, direction, source`,
    [D1, D2]
  )
  console.log('\n===== 1. market_news 新闻采集（事件分析输入）=====')
  let lastDay = ''
  for (const r of news as any[]) {
    if (r.day !== lastDay) { console.log(`--- ${r.day} ---`); lastDay = r.day }
    console.log(`  ${r.direction}  ${r.source}  ${r.n} 条`)
  }
  if (!(news as any[]).length) console.log('  （无记录）')

  // 2. LLM 事件判定落库（输出侧）
  const [impacts] = await conn.execute(
    `SELECT DATE_FORMAT(analyzedAt, '%Y-%m-%d') AS day, DATE_FORMAT(analyzedAt, '%H:%i') AS atTime,
            direction, impact, tradeDate, JSON_LENGTH(targets) AS targetCount, LEFT(analysis, 60) AS brief
     FROM market_event_impact WHERE analyzedAt >= ? AND analyzedAt < DATE_ADD(?, INTERVAL 1 DAY)
     ORDER BY analyzedAt`,
    [D1, D2]
  )
  console.log('\n===== 2. market_event_impact LLM 事件判定（时间轴数据源）=====')
  for (const r of impacts as any[]) {
    console.log(`  ${r.day} ${r.atTime}  [${r.direction}] ${r.impact}  tradeDate=${String(r.tradeDate).slice(0, 10)}  targets=${r.targetCount}  ${r.brief}...`)
  }
  if (!(impacts as any[]).length) console.log('  （无记录）')

  // 3. 研判 + 命中回填状态
  const [outlook] = await conn.execute(
    `SELECT DATE_FORMAT(tradeDate, '%Y-%m-%d') AS day, direction, slot, action, conviction,
             actualChangePct, hit, DATE_FORMAT(createdAt, '%m-%d %H:%i') AS created
     FROM market_outlook WHERE tradeDate >= ? AND tradeDate < DATE_ADD(?, INTERVAL 1 DAY)
     ORDER BY tradeDate, direction, slot`,
    [D1, D2]
  )
  console.log('\n===== 3. market_outlook 研判行 + 命中回填状态 =====')
  for (const r of outlook as any[]) {
    const backfill = r.actualChangePct === null ? '未回填' : `actual=${r.actualChangePct}% hit=${r.hit === 1 ? 'true' : r.hit === 0 ? 'false' : 'null'}`
    console.log(`  ${r.day} ${r.direction}/${r.slot}  action=${r.action} conviction=${r.conviction}  ${backfill}  (生成于 ${r.created})`)
  }
  if (!(outlook as any[]).length) console.log('  （无记录）')

  // 4. 工作流运行统计
  const [runs] = await conn.execute(
    `SELECT d.name AS defName, r.status, COUNT(*) AS n,
            MIN(DATE_FORMAT(r.createdAt, '%m-%d %H:%i')) AS firstAt, MAX(DATE_FORMAT(r.createdAt, '%m-%d %H:%i')) AS lastAt
     FROM workflow_run r JOIN workflow_definition d ON r.definitionId = d.id
     WHERE r.createdAt >= ? AND r.createdAt < DATE_ADD(?, INTERVAL 1 DAY)
     GROUP BY d.name, r.status ORDER BY d.name, r.status`,
    [D1, D2]
  )
  console.log('\n===== 4. workflow_run 工作流运行（11-10 ~ 11-11）=====')
  for (const r of runs as any[]) {
    console.log(`  ${r.defName}  ${r.status} × ${r.n}  (首跑 ${r.firstAt} / 末跑 ${r.lastAt})`)
  }
  if (!(runs as any[]).length) console.log('  （无记录）')

  // 5. 邮件触发痕迹（cron_config 去重键）
  const [kv] = await conn.execute(
    `SELECT configKey, LEFT(configValue, 300) AS v, DATE_FORMAT(updatedAt, '%m-%d %H:%i') AS atTime
     FROM cron_config WHERE configKey LIKE 'market_anomaly_alerts:%' OR configKey LIKE 'market_event_alerts:%'
     ORDER BY configKey`
  )
  console.log('\n===== 5. cron_config 邮件去重键（异动/事件即时邮件触发痕迹）=====')
  for (const r of kv as any[]) {
    console.log(`  ${r.configKey}  (更新于 ${r.atTime})`)
    console.log(`    ${r.v}`)
  }
  if (!(kv as any[]).length) console.log('  （无记录）')

  await conn.end()
}
main().catch(e => { console.error('核查失败:', e.message); process.exit(1) })
