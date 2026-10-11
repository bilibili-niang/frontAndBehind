import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT id, hasTree, LEFT(fileTree, 300) AS fileTreeHead, linkCheckedAt, treeProbedAt FROM share WHERE id = '6f2c6c5a00d44af7bf4d643f68d121e9'",
  { type: 'SELECT' },
).catch(async () => {
  return seq.query("SELECT id, hasTree, LEFT(fileTree, 300) AS fileTreeHead, linkCheckedAt FROM share WHERE id = '6f2c6c5a00d44af7bf4d643f68d121e9'", { type: 'SELECT' })
})
for (const r of rows as any[]) {
  console.log('hasTree:', r.hasTree)
  console.log('fileTree 头部:', r.fileTreeHead)
  console.log('linkCheckedAt:', r.linkCheckedAt)
}
await seq.close()
