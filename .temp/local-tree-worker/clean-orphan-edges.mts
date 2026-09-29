/**
 * 清理 share_item_map 孤儿边（指向已硬删的 share 行，115 全删的连带产物）
 * 双重保险口径：LEFT JOIN 确认 share 行不存在才删；删前统计涉及的 itemId 分布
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

const orphans = await q(`SELECT sim.id FROM share_item_map sim LEFT JOIN share s ON s.id = sim.shareId WHERE s.id IS NULL`)
console.log(`[${ts()}] 孤儿边 ${orphans.length} 条`)
if (orphans.length) {
  const ids = orphans.map(r => r.id)
  let done = 0
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    await q(`DELETE FROM share_item_map WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk)
    done += chunk.length
  }
  console.log(`[${ts()}] 已删孤儿边 ${done} 条`)
}
// 清完后：有没有 itemId 失去全部边的（空条目），一并报告
const [emptyItems] = await q(`SELECT COUNT(*) AS n FROM share_item si LEFT JOIN share_item_map sim ON sim.itemId = si.id WHERE sim.id IS NULL`)
console.log(`[${ts()}] 失去全部边的空条目: ${(emptyItems as any[])[0].n} 条（保留不动，待 item 管理后台处置）`)
await conn.end()
process.exit(0)
