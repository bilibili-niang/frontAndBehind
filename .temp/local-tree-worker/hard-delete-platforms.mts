/**
 * 多平台全量硬删除（2026-09-29 用户拍板：TIANYI/OTHER/CMCC 性价比低全删，不留备份）
 * 幂等：无行则退出。删后自动清孤儿 share_item_map 边。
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

const PLATFORMS = ['TIANYI', 'OTHER', 'CMCC']
for (const p of PLATFORMS) {
  const rows = await q(`SELECT id FROM share WHERE platform = ?`, [p])
  console.log(`[${ts()}] ${p}: 待删 ${rows.length} 行`)
  const ids = (rows as any[]).map(r => r.id)
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500)
    await q(`DELETE FROM share WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk)
  }
  const after = await q(`SELECT COUNT(*) AS n FROM share WHERE platform = ?`, [p])
  console.log(`[${ts()}] ${p}: 删除完成，表内剩余 ${(after as any[])[0].n} 行`)
}

// 连带清理孤儿 item 边
const orphans = await q(`SELECT sim.id FROM share_item_map sim LEFT JOIN share s ON s.id = sim.shareId WHERE s.id IS NULL`)
console.log(`[${ts()}] 孤儿 item 边: ${orphans.length} 条`)
const oidList = (orphans as any[]).map(r => r.id)
for (let i = 0; i < oidList.length; i += 500) {
  const chunk = oidList.slice(i, i + 500)
  await q(`DELETE FROM share_item_map WHERE id IN (${chunk.map(() => '?').join(',')})`, chunk)
}
if (oidList.length) console.log(`[${ts()}] 孤儿边已清 ${oidList.length} 条`)

// 终态
const r1 = await q(`SELECT COUNT(*) AS n FROM share`)
console.log(`[${ts()}] share 全量剩余: ${r1[0].n} 行`)
const r2 = await q(`SELECT platform, COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND linkStatus IN (0,1) AND fileTree IS NULL GROUP BY platform ORDER BY n DESC`)
console.log(`[${ts()}] 无树队列终态:`)
for (const r of r2 as any[]) console.log(`  - ${r.platform}: ${r.n}`)
await conn.end()
process.exit(0)
