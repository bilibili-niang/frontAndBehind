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
async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const cols = (await c.query('SHOW COLUMNS FROM workflow_definition'))[0] as any[]
  console.log('列:', cols.map((x: any) => x.Field).join(', '))
  const row = (await c.query("SELECT * FROM workflow_definition WHERE id = 20"))[0] as any[]
  const r = row[0]
  for (const k of Object.keys(r)) {
    const v = r[k]
    if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
      try {
        const j = JSON.parse(v)
        console.log('\n[' + k + '] 类型=' + (Array.isArray(j) ? 'array(' + j.length + ')' : 'object keys=' + Object.keys(j).join(',')))
        console.log(JSON.stringify(j).slice(0, 1200))
      } catch { console.log('[' + k + '] 非JSON: ' + String(v).slice(0, 200)) }
    } else {
      console.log('[' + k + '] ' + String(v).slice(0, 120))
    }
  }
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
