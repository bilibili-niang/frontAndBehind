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
const env = parseEnv(path.join(appDir, '.env.development')) // 远程生产库
const KEY = 'gold_intraday_retention_days'
const NEW_DAYS = 3650
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const cols = await q('SHOW COLUMNS FROM cron_config') as any[]
  const colNames = cols.map((x: any) => x.Field)
  console.log('cron_config 列:', colNames.join(', '))
  const rows = await q('SELECT * FROM cron_config WHERE configKey = ?', [KEY]) as any[]
  console.log('当前值:', rows.length ? JSON.stringify(rows[0]) : '(不存在，代码默认 90)')
  // 参照一行已有配置确认 value 格式
  const sample = await q('SELECT configKey, configValue FROM cron_config LIMIT 3') as any[]
  sample.forEach((r: any) => console.log('  格式参照:', r.configKey, '=', r.configValue))
  if (rows.length) {
    await q('UPDATE cron_config SET configValue = ? WHERE configKey = ?', [String(NEW_DAYS), KEY])
    console.log('已更新: ' + KEY + ' = ' + rows[0].configValue + ' -> ' + NEW_DAYS)
  } else {
    if (colNames.includes('note')) {
      await q('INSERT INTO cron_config (configKey, configValue, note) VALUES (?, ?, ?)', [KEY, String(NEW_DAYS), '分钟线滚动保留天数（2026-11-24 由 90 调大，永久保留分钟级行情）'])
    } else {
      await q('INSERT INTO cron_config (configKey, configValue) VALUES (?, ?)', [KEY, String(NEW_DAYS)])
    }
    console.log('已新增: ' + KEY + ' = ' + NEW_DAYS)
  }
  const back = await q('SELECT * FROM cron_config WHERE configKey = ?', [KEY]) as any[]
  console.log('回读验证:', JSON.stringify(back[0]))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
