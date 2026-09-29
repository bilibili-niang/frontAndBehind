/** 附属查询：本地批已处理行的 fileTree 现值（哨兵是否落库，只读） */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const ids = ['989e9a05e9d24319ba8be2c046c0597c','a3bd003aad7f46e4b28fc2111143de28','266a6b4d27ee4f7cac6bf3ced7879753']
for (const id of ids) {
  const [rows] = await conn.query(`SELECT id, platform, linkStatus, fileTree FROM share WHERE id = ?`, [id])
  const r = (rows as any[])[0]
  if (!r) { console.log(`- ${id.slice(0,8)}: 不存在`); continue }
  console.log(`- ${r.platform} linkStatus=${r.linkStatus} fileTree=${r.fileTree === null ? 'NULL' : String(JSON.stringify(r.fileTree)).slice(0, 100)}`)
}
await conn.end()
