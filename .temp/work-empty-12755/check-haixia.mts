import { createRequire } from 'module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const { Sequelize } = require('sequelize')
const fs = require('fs')
const envText = fs.readFileSync('R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', 'utf-8')
const env: Record<string, string> = {}
for (const line of envText.split('\n')) { const m = line.match(/^([A-Z_]+)=(.*)$/); if (m) env[m[1]] = m[2].trim() }
const seq = new Sequelize(env.DATABASE_NAME, env.DATABASE_USER || 'root', env.DATABASE_PASSWORD, { host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), dialect: 'mysql', logging: false })
const rows: any[] = await seq.query(
  "SELECT id, title, platform, extractCode, hasTree, LEFT(fileTree, 400) AS fileTreeHead, linkCheckedAt, treeProbedAt FROM share WHERE title LIKE '海峡%' LIMIT 3",
  { type: 'SELECT' },
).catch(async () => seq.query("SELECT id, title, platform, extractCode, hasTree, LEFT(fileTree, 400) AS fileTreeHead, linkCheckedAt FROM share WHERE title LIKE '海峡%' LIMIT 3", { type: 'SELECT' }))
for (const r of rows as any[]) {
  console.log(`${r.id} [${r.platform}] code=${r.extractCode} hasTree=${r.hasTree} linkCheckedAt=${r.linkCheckedAt} treeProbedAt=${r.treeProbedAt ?? '-'}`)
  console.log('  fileTree:', r.fileTreeHead)
}
// 顺带统计:全库 BAIDU 有码无树的量级(这个需求的盘子)
const [stat] = (await seq.query(
  "SELECT COUNT(*) AS n FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND extractCode IS NOT NULL AND extractCode != '' AND hasTree=0",
)) as any[]
console.log('全库 BAIDU 有码活链无树:', (stat as any)[0].n, '条')
const [stat2] = (await seq.query(
  "SELECT COUNT(*) AS n FROM share WHERE platform='BAIDU' AND status=0 AND linkStatus=1 AND (extractCode IS NULL OR extractCode='') AND hasTree=0",
)) as any[]
console.log('全库 BAIDU 无码活链无树:', (stat2 as any)[0].n, '条')
await seq.close()
