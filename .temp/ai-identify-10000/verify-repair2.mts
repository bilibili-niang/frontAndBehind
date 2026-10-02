import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
for (const sid of ['2a81c2df%', 'bf2a18b8%']) {
  const rows = await q(`SELECT i.title, i.kind, i.externalSource, i.externalId, i.matchStatus, m.evidence FROM share_item_map m JOIN share_item i ON i.id=m.itemId WHERE m.shareId LIKE ?`, [sid])
  console.log(sid.slice(0,8), '全部边', rows.length, ':')
  for (const r of rows) console.log(`   - ${String(r.title).slice(0,24)} [${r.kind}] ${r.externalSource}:${String(r.externalId).slice(0,10)} ${r.matchStatus} ev=${JSON.stringify(r.evidence?.paths||[]).slice(0,50)}`)
}
await conn.end()
