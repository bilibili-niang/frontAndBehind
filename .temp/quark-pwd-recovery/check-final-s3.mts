/** S3 终验：Re：从零上卷的 recoveryPages 按页记录 + extractCode 恢复 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`SELECT extractCode, recoveryPages FROM share WHERE id='b538a47f8e99413582c01d0a03fc6135'`)
const r = rows[0]
console.log(`extractCode = ${r.extractCode}（期望恢复为 Zima）`)
const pages = r.recoveryPages || []
console.log(`recoveryPages = ${pages.length} 条：`)
for (const p of pages) {
  console.log(`- [${p.jobId?.slice(0,8)}] outcome=${p.outcome} page=${(p.pageUrl || '(摘要)').slice(0, 55)}`)
  if (p.candidates?.length) console.log(`  candidates: ${p.candidates.map((c: any) => `${c.code}(${c.ok ? 'OK' : 'FAIL'})`).join(', ')}`)
}
await conn.end()
