import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string) => (await conn.query(sql))[0] as any[]
console.log('有 item 的资源数:', (await q('SELECT COUNT(DISTINCT shareId) n FROM share_item_map'))[0].n)
console.log('share_item 总数:', (await q('SELECT COUNT(*) n FROM share_item'))[0].n)
console.log('share_item_map 总边数:', (await q('SELECT COUNT(*) n FROM share_item_map'))[0].n)
await conn.end()
