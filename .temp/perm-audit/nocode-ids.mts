import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.DATABASE_USERNAME ?? 'root', password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})
const [rows] = await conn.query(`
  (SELECT id, platform, linkStatus, status FROM share WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode='') AND platform='QUARK' AND linkStatus=1 AND status=0 LIMIT 1)
  UNION ALL
  (SELECT id, platform, linkStatus, status FROM share WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode='') AND platform='ALIYUN' AND status=0 LIMIT 1)
  UNION ALL
  (SELECT id, platform, linkStatus, status FROM share WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode='') AND platform='BAIDU' AND linkStatus=2 LIMIT 1)`)
console.log(JSON.stringify(rows))
await conn.end()
