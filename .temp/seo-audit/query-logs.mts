/**
 * SEO 推送日志只读审计脚本（2026-11-20）
 *
 * 目的：直连生产库（122.51.117.18:23303）读取 seo_push_log / seo_url_list，
 * 核实 SEO 推送的真实运行情况（是否在推、各引擎成败、最近一次时间）。
 *
 * 连接口径与 .env.development 一致（生产库直连），只读，不写任何数据。
 * 用法：cd backend/apps/crossPlatformBackend && node --import tsx ../../.temp/seo-audit/query-logs.mts
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const appDir = path.resolve(process.cwd())
const req = createRequire(path.join(appDir, 'package.json'))
const { Sequelize } = req('sequelize')

const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
const env: Record<string, string> = {}
for (const line of envText.split(/\r?\n/)) {
  if (/^[A-Za-z_]+=/.test(line)) {
    const i = line.indexOf('=')
    env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
}

const host = process.env.DBH || env.DATABASE_HOST || '122.51.117.18'
const port = Number(process.env.DBP || env.DATABASE_PORT || 23303)
const sequelize = new Sequelize(env.DATABASE_NAME, env.USER_NAME, env.DATABASE_PASSWORD, {
  dialect: 'mysql',
  host,
  port,
  logging: false
})

async function q<T = any>(sql: string): Promise<T> {
  const [rows] = await sequelize.query(sql)
  return rows as T
}

async function main() {
  console.log(`=== 连接 ${host}:${port}/${env.DATABASE_NAME} ===\n`)

  const total = await q<Array<{ c: number }>>('SELECT COUNT(*) c FROM seo_push_log')
  console.log(`seo_push_log 总行数: ${total[0].c}`)

  const byEngine = await q<Array<{ engine: string; n: number; mn: string; mx: string }>>(
    `SELECT engine, COUNT(*) n, MIN(createdAt) mn, MAX(createdAt) mx
     FROM seo_push_log GROUP BY engine ORDER BY engine`
  )
  console.log('\n按引擎汇总:')
  byEngine.forEach((r) => console.log(`  ${r.engine}: ${r.n} 次（${r.mn} ~ ${r.mx}）`))

  const byTrigger = await q<Array<{ triggerType: string; n: number }>>(
    `SELECT triggerType, COUNT(*) n FROM seo_push_log GROUP BY triggerType`
  )
  console.log('\n按触发方式:', JSON.stringify(byTrigger))

  const recent = await q<
    Array<{
      engine: string
      triggerType: string
      urlCount: number
      successCount: number
      failCount: number
      durationMs: number
      err: string
      createdAt: string
    }>
  >(
    `SELECT engine, triggerType, urlCount, successCount, failCount, durationMs,
            LEFT(errorMsg, 160) err, createdAt
     FROM seo_push_log ORDER BY id DESC LIMIT 30`
  )
  console.log('\n最近 30 条推送日志:')
  recent.forEach((r) =>
    console.log(
      `  ${r.createdAt} | ${r.engine.padEnd(14)} | ${r.triggerType.padEnd(8)} | ` +
        `total=${r.urlCount} ok=${r.successCount} fail=${r.failCount} | ${r.durationMs}ms | ${r.err || '-'}`
    )
  )

  // 最近 14 天逐引擎成败（判断是否「在跑但全失败」）
  const recentOk = await q<
    Array<{ engine: string; d: string; n: number; ok_sum: number; fail_sum: number }>
  >(
    `SELECT engine, DATE(createdAt) d, COUNT(*) n,
            SUM(successCount) ok_sum, SUM(failCount) fail_sum
     FROM seo_push_log
     WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 14 DAY)
     GROUP BY engine, DATE(createdAt) ORDER BY d DESC, engine`
  )
  console.log('\n最近 14 天逐引擎:')
  recentOk.forEach((r) =>
    console.log(`  ${r.d} | ${r.engine.padEnd(14)} | 次数=${r.n} ok合计=${r.ok_sum} fail合计=${r.fail_sum}`)
  )

  // seo_url_list 概况
  const urlTotal = await q<Array<{ c: number }>>('SELECT COUNT(*) c FROM seo_url_list')
  const urlActive = await q<Array<{ c: number }>>('SELECT COUNT(*) c FROM seo_url_list WHERE isActive = 1')
  console.log(`\nseo_url_list 总数: ${urlTotal[0].c}，isActive=1: ${urlActive[0].c}`)
  const urlSample = await q<Array<{ url: string; type: string; source: string; lastPushedAt: string | null }>>(
    `SELECT url, type, source, lastPushedAt FROM seo_url_list ORDER BY id DESC LIMIT 8`
  )
  console.log('seo_url_list 最近 8 条:')
  urlSample.forEach((r) => console.log(`  ${r.url} | ${r.type} | ${r.source} | last=${r.lastPushedAt}`))

  await sequelize.close()
}

main().catch((e) => {
  console.error('审计失败:', e.message)
  process.exit(1)
})
