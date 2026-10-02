import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]

const item = await q("SELECT id, title, originalTitle, kind, seasonNumber, externalSource, externalId, matchStatus, matchConfidence, year, posterPath FROM share_item WHERE groupKey = 'e:tmdb:1435431'")
console.log('== 条目 ==')
for (const r of item) console.log(JSON.stringify(r))

for (const it of item) {
  const edges = await q("SELECT m.id, m.shareId, m.contentConfidence, m.evidence FROM share_item_map m WHERE m.itemId = ?", [it.id])
  console.log(`== 边 ${edges.length} 条 ==`)
  for (const e of edges) {
    const s = await q("SELECT id, title, platform, status, linkStatus, aiReviewStatus, aiReviewedAt FROM share WHERE id = ?", [e.shareId])
    const row = s[0] || {}
    console.log(`  ${e.shareId.slice(0,8)} [${row.platform}] ${String(row.title).slice(0,40)} | conf=${e.contentConfidence} | 审查=${row.aiReviewStatus}@${row.aiReviewedAt ? new Date(row.aiReviewedAt).toISOString().slice(5,16) : '-'} | 证据=${JSON.stringify(e.evidence?.paths || []).slice(0,120)}`)
  }
}
await conn.end()
