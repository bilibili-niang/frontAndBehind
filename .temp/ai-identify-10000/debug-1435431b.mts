import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const items = await q("SELECT id, title, kind, seasonNumber, externalSource, externalId, matchStatus, year, groupKey FROM share_item WHERE externalSource='tmdb' AND externalId='1435431'")
for (const it of items) {
  console.log('== 条目 ==', JSON.stringify(it))
  const edges = await q("SELECT shareId, contentConfidence, evidence FROM share_item_map WHERE itemId = ?", [it.id])
  console.log('边', edges.length, '条:')
  for (const e of edges) {
    const s = await q("SELECT title, platform, status, linkStatus, aiReviewStatus, aiReviewResult FROM share WHERE id = ?", [e.shareId])
    const r = s[0] || {}
    const kw = r.aiReviewResult?.keywords
    console.log(`  ${e.shareId.slice(0,8)} [${r.platform}] ${String(r.title).slice(0,44)} | conf=${e.contentConfidence} | ${r.aiReviewStatus}`)
    console.log(`    证据: ${JSON.stringify((e.evidence?.paths||[]).slice(0,3)).slice(0,200)}`)
  }
}
await conn.end()
