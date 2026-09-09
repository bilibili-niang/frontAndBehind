// 只读统计：缺码资源的平台/链接状态分布，量化"找回提取码"按钮的真实作用域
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

const q = async (label: string, sql: string) => {
  const [rows] = await conn.query(sql)
  console.log(`\n== ${label} ==`)
  for (const r of rows as any[]) console.log(' ', JSON.stringify(r))
}

await q('全库资源 按平台×缺码', `
  SELECT platform,
         COUNT(*) AS total,
         SUM(extractCode IS NULL OR extractCode='') AS noCode
  FROM share WHERE deletedAt IS NULL GROUP BY platform ORDER BY total DESC`)

await q('缺码资源 按链接状态', `
  SELECT platform, linkStatus,
         SUM(status=0) AS onlineCnt, SUM(status=1) AS offlineCnt
  FROM share
  WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode='')
  GROUP BY platform, linkStatus ORDER BY platform, linkStatus`)

await q('找回真实作用域: 缺码+在线+链接有效/未检测+百度夸克', `
  SELECT platform, linkStatus, COUNT(*) AS cnt
  FROM share
  WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode='')
    AND status=0 AND linkStatus IN (0,1)
    AND platform IN ('BAIDU','QUARK')
  GROUP BY platform, linkStatus`)
await conn.end()
