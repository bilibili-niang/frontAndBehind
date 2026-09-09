/** S3 自测：查库验证 recoveryPages 沉淀 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`SELECT recoveryPages FROM share WHERE id='b4acbda287924b1d9ff74ca073c8f931'`)
const pages = rows[0]?.recoveryPages
if (!pages || pages.length === 0) {
  console.log('recoveryPages: 未写入（任务可能还在跑或写入失败）')
} else {
  console.log(`recoveryPages: ${pages.length} 条记录`)
  for (const p of pages) {
    console.log(`- outcome=${p.outcome} | pageUrl=${(p.pageUrl || '(摘要)').slice(0, 60)} | checkedAt=${p.checkedAt}`)
    console.log(`  candidates=${JSON.stringify(p.candidates)}`)
    console.log(`  jobId=${p.jobId?.slice(0, 8)}`)
  }
}
await conn.end()
