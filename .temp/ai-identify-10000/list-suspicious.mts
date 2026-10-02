import { createRequire } from 'node:module'
const req = createRequire(process.cwd() + '/package.json')
req('dotenv').config({ path: '.env.development' })
const mysql: typeof import('mysql2/promise') = req('mysql2/promise')
const conn = await mysql.createConnection({ host: '122.51.117.18', port: 23303, user: 'root', password: 'mysql_azHdJz', database: 'admin_project', connectTimeout: 15000 })
const q = async (sql: string, v: any[] = []) => (await conn.query(sql, v))[0] as any[]
const rows = await q(`SELECT id, title, platform, status, linkStatus, aiReviewResult FROM share WHERE deletedAt IS NULL AND aiReviewStatus='suspicious' ORDER BY id`)
console.log('待人工总数:', rows.length)
for (const r of rows) {
  const res = r.aiReviewResult || {}
  const cat = res.legalCategory ?? '-'
  const conf = res.legalConfidence ?? '-'
  const hasTree = res.treeKind ? 'T' : '-'
  const ev = (res.legalEvidence || []).join('|').slice(0, 60)
  console.log(`${r.id.slice(0,8)} ${hasTree} st=${r.status} [${cat}@${conf}] ${String(r.title).slice(0,42)} | ${ev}`)
}
await conn.end()
