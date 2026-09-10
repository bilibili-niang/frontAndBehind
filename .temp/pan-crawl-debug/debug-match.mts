// 逐层调 matchTitle 输入，定位 no-match 原因
import { createRequire } from 'node:module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require('mysql2/promise')
require('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const { probeShare } = await import('file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber.ts')
const { cleanName, dice } = await import('file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/PanCrawl/search/titleMatcher.ts')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME })
const [rows] = await conn.query(`SELECT id,title,url,extractCode FROM share WHERE id='903c6915a94848eba4f0ba6fad396ace'`)
const r = rows[0]
const probed = await probeShare(r.url, { extractCode: r.extractCode, fetchTree: true })
console.log('probe title:', JSON.stringify(probed?.title), 'status:', probed?.linkStatus)
console.log('tree:', JSON.stringify(probed?.tree)?.slice(0, 300))
console.log('cleanName(钢铁森林):', JSON.stringify(cleanName('钢铁森林')))
console.log('cleanName(森中有林):', JSON.stringify(cleanName('森中有林')))
await conn.end()
