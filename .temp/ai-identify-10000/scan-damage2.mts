import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const col = await q(`SELECT COLUMN_TYPE, DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='admin_project' AND TABLE_NAME='share_item_map' AND COLUMN_NAME='evidence'`)
console.log('evidence 列类型:', JSON.stringify(col[0]))
const sample = await q(`SELECT id, itemId, evidence FROM share_item_map WHERE shareId LIKE '2a81c2df%' LIMIT 3`)
for (const s of sample) console.log('raw:', typeof s.evidence, JSON.stringify(s.evidence).slice(0, 200))
await conn.end()
