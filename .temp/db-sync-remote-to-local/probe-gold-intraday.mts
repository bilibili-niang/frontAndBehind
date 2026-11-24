import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try { mysql2 = req('mysql2/promise') } catch { mysql2 = createRequire(req.resolve('sequelize'))('mysql2/promise') }
function parseEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
      const i = line.indexOf('=')
      env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return env
}
const env = parseEnv(path.join(appDir, '.env'))
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const gran = await q('SELECT granularity, COUNT(*) c, MIN(barTime) oldest, MAX(barTime) newest, MAX(updatedAt) lastTouch FROM market_gold_quote_intraday GROUP BY granularity') as any[]
  console.log('=== 按 granularity 分布 ===')
  gran.forEach((r: any) => console.log('  ' + r.granularity.padEnd(8) + ' ' + String(r.c).padStart(8) + ' 行 · barTime ' + r.oldest + ' ~ ' + r.newest + ' · 最后触碰 ' + r.lastTouch))
  const prod = await q("SELECT sourceType, sourceId, granularity, COUNT(*) c FROM market_gold_quote_intraday GROUP BY sourceType, sourceId, granularity ORDER BY c DESC LIMIT 12") as any[]
  console.log('\n=== 品种 × 粒度 TOP12 ===')
  prod.forEach((r: any) => console.log('  ' + r.sourceType + '/' + r.sourceId + '/' + r.granularity + ' = ' + r.c + ' 行'))
  const touch = await q("SELECT DATE_FORMAT(updatedAt, '%H:%i') m, COUNT(*) c FROM market_gold_quote_intraday WHERE updatedAt >= '2026-11-24 11:00:00' GROUP BY m ORDER BY m LIMIT 30") as any[]
  console.log('\n=== 11:00 后 updatedAt 按分钟触碰数（前 30 桶）===')
  touch.forEach((r: any) => console.log('  ' + r.m + '  ' + r.c + ' 行被刷新'))
  const cj = await q("SELECT id, type, name, enabled, cronExpression, cron FROM cron_job WHERE name LIKE '%金%' OR name LIKE '%gold%' OR name LIKE '%行情%' OR type LIKE '%gold%' OR type LIKE '%market%'") as any[]
  console.log('\n=== cron_job 黄金/行情任务 ===')
  cj.forEach((r: any) => console.log('  id=' + r.id + ' type=' + r.type + ' name=' + r.name + ' enabled=' + r.enabled + ' cron=' + (r.cronExpression || r.cron || '-')))
  await c.end()
}
main().catch((e: any) => { console.error('探测失败:', e?.message || e); process.exit(1) })
