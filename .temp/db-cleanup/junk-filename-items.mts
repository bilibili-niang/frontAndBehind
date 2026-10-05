/** 清扫「纯序号文件名」垃圾条目（只读盘点 → 确认后删除由调用方控制） */
import { createRequire } from 'node:module'

const req = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
req('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development', override: true })

async function main() {
  const mysql = req('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  // 纯序号文件名（可带视频/电子书扩展名）：01.rmvb / 5.mkv / 123.mp4…
  const pattern = `^[0-9]{1,4}\\\\.(rmvb|mkv|mp4|avi|ts|wmv|flv|mov|m2ts|iso)$`
  const [cnt] = await conn.query(
    `SELECT COUNT(*) n FROM share_item WHERE externalSource='none' AND matchStatus IN ('notFound','pending') AND title REGEXP ?`,
    [pattern.replace('\\\\.', '\\.')]
  )
  console.log('纯序号文件名垃圾条目:', JSON.stringify(cnt))
  const [sample] = await conn.query(
    `SELECT title, kind, matchStatus FROM share_item WHERE externalSource='none' AND matchStatus IN ('notFound','pending') AND title REGEXP ? LIMIT 10`,
    [pattern.replace('\\\\.', '\\.')]
  )
  console.log('样例:', JSON.stringify(sample, null, 1))
  await conn.end()
}

void main()
