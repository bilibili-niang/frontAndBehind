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
const env = parseEnv(path.join(appDir, '.env.development'))
const LOG_ID = '9b3b264e6e1740f880c9c7fb6cb8e6ef'
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const one = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0] as any[]
  for (let i = 0; i < 6; i++) {
    const rows = (await c.query('SELECT status, LEFT(COALESCE(message, \'\'), 300) msg, LEFT(COALESCE(errorMessage, \'\'), 300) err, finishedAt FROM cron_log WHERE id = ?', [LOG_ID]))[0] as any[]
    if (rows.length) {
      const r = rows[0]
      console.log('状态:', r.status, '· 完成:', r.finishedAt || '(进行中)')
      if (r.err) console.log('错误:', r.err)
      if (r.msg) console.log('消息:', r.msg)
      if (r.status !== 'running' && r.status !== 'pending') break
    } else console.log('第' + (i + 1) + '轮: 记录未找到')
    await new Promise(res => setTimeout(res, 8000))
  }
  // 对照：最近5条 shareMaintain 执行
  const recent = (await c.query("SELECT DATE_FORMAT(startedAt, '%H:%i:%s') t, status, LEFT(COALESCE(message, errorMessage, ''), 140) m FROM cron_log WHERE jobName LIKE '%shareMaintain%' ORDER BY startedAt DESC LIMIT 5"))[0] as any[]
  console.log('\n最近5条 shareMaintain:')
  recent.forEach((r: any) => console.log('  [' + r.t + '] ' + r.status + ' | ' + String(r.m).replace(/\s+/g, ' ')))
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
