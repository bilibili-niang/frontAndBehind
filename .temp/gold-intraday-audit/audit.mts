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
  const q = async (sql: string) => (await c.query(sql))[0]
  const r1 = await q("SELECT granularity, COUNT(*) total, SUM(open IS NULL) o_n, SUM(close IS NULL) c_n, SUM(volume IS NULL) v_n, SUM(amount IS NULL) a_n FROM market_gold_quote_intraday GROUP BY granularity")
  console.log('=== 各粒度空值率 ===')
  r1.forEach((r: any) => console.log('  ' + r.granularity.padEnd(8) + ' 总数 ' + r.total + ' · open空 ' + r.o_n + ' · close空 ' + r.c_n + ' · volume空 ' + r.v_n + ' · amount空 ' + r.a_n))
  const r2 = await q("SELECT sourceId, COUNT(*) bars, COUNT(DISTINCT DATE(barTime)) days, MIN(DATE(barTime)) d0, MAX(DATE(barTime)) d1 FROM market_gold_quote_intraday WHERE granularity='minute' GROUP BY sourceId")
  console.log('\n=== minute 各品种覆盖 ===')
  r2.forEach((r: any) => console.log('  ' + r.sourceId.padEnd(10) + String(r.bars).padStart(6) + ' 行 / ' + r.days + ' 天 (' + r.d0 + ' ~ ' + r.d1 + ')'))
  const r3 = await q("SELECT sourceId, MIN(bars) min_day, ROUND(AVG(bars)) avg_day, MAX(bars) max_day, SUM(CASE WHEN bars < 0.5 * avg_all THEN 1 ELSE 0 END) sparse_days FROM (SELECT sourceId, DATE(barTime) d, COUNT(*) bars, AVG(COUNT(*)) OVER (PARTITION BY sourceId) avg_all FROM market_gold_quote_intraday WHERE granularity='minute' GROUP BY sourceId, DATE(barTime)) t GROUP BY sourceId")
  console.log('\n=== minute 每品种日 bar 数（完整性/断档） ===')
  r3.forEach((r: any) => console.log('  ' + r.sourceId.padEnd(10) + ' 日均 ' + r.avg_day + ' · 最少 ' + r.min_day + ' · 最多 ' + r.max_day + ' · 腰斩天 ' + r.sparse_days))
  const r4 = await q("SELECT sourceId, COUNT(*) big_gaps, COUNT(DISTINCT DATE(barTime)) gap_days FROM (SELECT sourceId, barTime, TIMESTAMPDIFF(MINUTE, LAG(barTime) OVER (PARTITION BY sourceId ORDER BY barTime), barTime) diff, TIME(barTime) tm FROM market_gold_quote_intraday WHERE granularity='minute') t WHERE diff > 3 AND ((tm BETWEEN '09:05:00' AND '11:25:00') OR (tm BETWEEN '13:35:00' AND '15:25:00')) GROUP BY sourceId")
  console.log('\n=== minute 日盘时段内 >3 分钟断档 ===')
  if (!r4.length) console.log('  无（日盘连续性完好）')
  r4.forEach((r: any) => console.log('  ' + r.sourceId.padEnd(10) + ' 断档 ' + r.big_gaps + ' 次 · 涉及 ' + r.gap_days + ' 天'))
  const r5 = await q("SELECT granularity, COUNT(*) c FROM market_gold_quote_intraday WHERE sourceId='AU9999' AND granularity IN ('minute','min5') AND barTime >= '2026-11-23 00:00:00' AND barTime < '2026-11-24 00:00:00' GROUP BY granularity")
  console.log('\n=== AU9999 11-23 单日：minute vs min5 冗余比 ===')
  r5.forEach((r: any) => console.log('  ' + r.granularity.padEnd(8) + r.c + ' 行'))
  const r6 = await q("SELECT data_length dl, index_length il, table_rows tr, avg_row_length arl FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='market_gold_quote_intraday'")
  const t = r6[0]
  console.log('\n=== 表物理体量 ===')
  console.log('  数据 ' + (t.dl / 1048576).toFixed(1) + ' MB + 索引 ' + (t.il / 1048576).toFixed(1) + ' MB · 平均行宽 ' + t.arl + ' B · 估算行数 ' + t.tr)
  await c.end()
}
main().catch((e: any) => { console.error('审计失败:', e?.message || e); process.exit(1) })
