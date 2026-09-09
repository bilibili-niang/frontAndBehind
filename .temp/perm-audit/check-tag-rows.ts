import { createRequire } from 'node:module'
import path from 'node:path'
async function main() {
const require = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = require('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const mysql = require('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME ?? 'root', password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})
await conn.query(`UPDATE shareTag st JOIN shareTagType stt ON stt.name='资源分类' SET st.typeId = stt.id WHERE st.typeId IS NULL`)
  console.log('typeId 修复完成')
  for (const t of ['shareTagType', 'shareTag', 'shareTagMap']) {
  try {
    const [rows] = await conn.query(`SELECT * FROM \`${t}\` LIMIT 10`)
    console.log(`== ${t} (${(rows as any[]).length}) ==`)
    for (const r of rows as any[]) console.log('  ', JSON.stringify(r))
  } catch (e: any) { console.log(`== ${t} ERROR: ${e.message}`) }
}
await conn.end()
}
main()
