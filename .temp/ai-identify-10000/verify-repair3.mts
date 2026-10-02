import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const items = await q(`SELECT id, title, kind, externalSource, externalId, matchStatus, createdAt, updatedAt FROM share_item WHERE title LIKE '碟中谍%' OR title LIKE '惊声尖笑%'`)
for (const r of items) console.log(`${String(r.title).slice(0,24)} [${r.kind}] ${r.externalSource}:${String(r.externalId).slice(0,10)} ${r.matchStatus} c=${new Date(r.createdAt).toISOString().slice(5,16)} u=${new Date(r.updatedAt).toISOString().slice(5,16)}`)
const edges = await q(`SELECT m.shareId, i.title FROM share_item_map m JOIN share_item i ON i.id=m.itemId WHERE i.title LIKE '碟中谍%' OR i.title LIKE '惊声尖笑%'`)
console.log('相关边:')
for (const e of edges) console.log(`   ${e.shareId.slice(0,8)} → ${String(e.title).slice(0,24)}`)
await conn.end()
