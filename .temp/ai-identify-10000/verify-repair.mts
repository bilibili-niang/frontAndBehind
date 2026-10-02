import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const bird = await q("SELECT id, title FROM share_item WHERE externalSource='tmdb' AND externalId='1435431'")
console.log('bird5 条目仍存在:', bird.length, bird[0]?.title ?? '')
for (const sid of ['2a81c2df%', 'bf136d98%', 'bf2a18b8%']) {
  const rows = await q(`SELECT i.title, i.externalSource, i.externalId, m.evidence FROM share_item_map m JOIN share_item i ON i.id=m.itemId WHERE m.shareId LIKE ? AND i.externalSource != 'none'`, [sid])
  console.log(sid.slice(0,8), '条目边', rows.length, ':')
  for (const r of rows.slice(0, 8)) console.log('   -', String(r.title).slice(0,30), `${r.externalSource}:${String(r.externalId).slice(0,10)}`, 'ev=', JSON.stringify(r.evidence?.paths||[]).slice(0,60))
}
await conn.end()
