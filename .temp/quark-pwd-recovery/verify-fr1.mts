const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [nullTree]: any = await conn.query(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NULL`)
console.log(`fileTree 非空但 tree=null 的资源: ${nullTree[0].n} 条（若>0 则它们已被双层判定滤掉）`)
const [explain]: any = await conn.query(`EXPLAIN SELECT * FROM share WHERE deletedAt IS NULL AND status=0 AND sourceType='crawl' AND (fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`)
console.log('EXPLAIN:', explain[0].type, '| rows≈', explain[0].rows, '| extra=', explain[0].Extra)
await conn.end()
