// 单独重测刚才 2 条失败样本（282236bb / 893c80bc）
import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
const mysql = req('mysql2/promise')
const dotenv = req('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env') })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
})
const [rows]: any[] = await conn.query(
  `SELECT id, url, extractCode FROM share WHERE platform='BAIDU' AND (id LIKE 'f187dc74%' OR id LIKE 'b26d8d6e')`)
await conn.end()
const { probeShare } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/index.ts')

for (const row of rows) {
  const code = row.extractCode?.trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null
  const out = await probeShare(row.url, { extractCode: code, fetchTree: true })
  function depth(n: any): number { if (!n?.children?.length) return 1; return 1 + Math.max(...n.children.map(depth)) }
  function cnt(n: any): number { return n ? 1 + (n.children || []).reduce((a: number, c: any) => a + cnt(c), 0) : 0 }
  console.log(`${row.id.slice(0,8)} 码=${code} status=${out.linkStatus} 树深=${depth(out.tree)} 节点=${cnt(out.tree)} fileCount=${out.fileCount} reason=${out.reason.slice(0, 40)}`)
  await new Promise(r => setTimeout(r, 2500))
}
