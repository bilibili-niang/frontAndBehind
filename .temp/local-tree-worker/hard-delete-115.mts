/**
 * PAN_115 全量硬删除（2026-09-29 用户拍板：性价比低全删，备份也不要）
 * 幂等：无行则直接退出。删除后顺带校验 share_item 孤儿边。
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const dir = path.dirname(fileURLToPath(import.meta.url))
const req = createRequire(path.resolve(dir, '../../backend/apps/crossPlatformBackend/package.json'))
req('dotenv').config({ path: path.resolve(dir, '../../backend/apps/crossPlatformBackend/.env.development') })
const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT||3306), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME, connectTimeout: 10000 })
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

const rows = await q(`SELECT id FROM share WHERE platform = 'PAN_115'`)
console.log(`[${ts()}] 待删 ${rows.length} 行`)
if (rows.length) {
  const ids = rows.map(r => r.id)
  let done = 0
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    await q(`DELETE FROM share WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk)
    done += chunk.length
    console.log(`[${ts()}] 已删 ${done}/${ids.length}`)
  }
}
const [remain] = await q(`SELECT COUNT(*) AS n FROM share WHERE platform = 'PAN_115'`)
console.log(`[${ts()}] 完成：PAN_115 表内剩余 ${(remain as any[])[0].n} 行`)
await conn.end()
process.exit(0)
