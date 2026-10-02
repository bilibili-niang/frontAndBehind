import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const [rows] = await conn.query("SELECT aiReviewStatus, COUNT(*) n FROM share WHERE aiReviewStatus='no_tree' AND deletedAt IS NULL GROUP BY aiReviewStatus")
console.log('no_tree 状态行数:', JSON.stringify(rows))
await conn.end()
