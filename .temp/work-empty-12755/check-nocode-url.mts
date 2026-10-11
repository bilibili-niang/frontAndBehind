/** 无码 313 条的 URL 卫生侦察:尾随脏字符/编码尾巴 */
import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT id, url FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND (extractCode IS NULL OR extractCode='') AND hasTree=0",
  { type: 'SELECT' },
)
let dirtyTail = 0, dirtyEncoded = 0, ok = 0
const samples: string[] = []
for (const r of rows as any[]) {
  const url = String(r.url)
  const tail = url.slice(-4)
  if (/%[0-9A-F]{2}/i.test(url.slice(-12))) { dirtyEncoded++; if (samples.length < 5) samples.push(url) }
  else if (/[^A-Za-z0-9_-]$/.test(url)) { dirtyTail++; if (samples.length < 5) samples.push(url) }
  else ok++
}
console.log(`无码无树 ${ (rows as any[]).length } 条:URL 干净 ${ok} / 尾随脏字符 ${dirtyTail} / 尾部带编码 ${dirtyEncoded}`)
for (const s of samples) console.log('  样例:', s)
await seq.close()
