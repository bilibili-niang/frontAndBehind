/** 只读统计：share 表提取码（extractCode）空缺分布，按平台分组 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default

dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME
})

// 1. 按平台统计空/非空提取码
const [rows]: any = await conn.query(`
  SELECT platform,
         COUNT(*) AS total,
         SUM(CASE WHEN extractCode IS NULL OR extractCode = '' THEN 1 ELSE 0 END) AS noCode,
         SUM(CASE WHEN extractCode IS NOT NULL AND extractCode != '' THEN 1 ELSE 0 END) AS hasCode
  FROM share WHERE deletedAt IS NULL
  GROUP BY platform ORDER BY total DESC
`)
console.log('=== 按平台统计（未删除） ===')
for (const r of rows) {
  const pct = ((r.noCode / r.total) * 100).toFixed(1)
  console.log(`${r.platform.padEnd(10)} 总 ${String(r.total).padStart(4)} | 无码 ${String(r.noCode).padStart(4)} (${pct}%) | 有码 ${r.hasCode}`)
}

// 2. 有码样本：看提取码来自什么形态的 URL query
const [withCode]: any = await conn.query(`
  SELECT url, extractCode FROM share
  WHERE deletedAt IS NULL AND extractCode IS NOT NULL AND extractCode != ''
  ORDER BY createdAt DESC LIMIT 8
`)
console.log('\n=== 有提取码样本（看 URL 是否带 query） ===')
for (const r of withCode) {
  const hasQuery = r.url.includes('?')
  console.log(`${r.extractCode.padEnd(8)} query=${hasQuery ? 'Y' : 'N'} ${r.url.slice(0, 70)}`)
}

// 3. 无码样本：百度/夸克各看几条
const [noCodeBaidu]: any = await conn.query(`
  SELECT url, title FROM share
  WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode = '') AND url LIKE '%pan.baidu.com%'
  ORDER BY createdAt DESC LIMIT 5
`)
console.log('\n=== 无码样本·百度（标题里可能含码线索） ===')
for (const r of noCodeBaidu) {
  console.log(`${r.title.slice(0, 45).padEnd(46)} ${r.url.slice(0, 55)}`)
}

const [noCodeQuark]: any = await conn.query(`
  SELECT url, title FROM share
  WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode = '') AND url LIKE '%pan.quark.cn%'
  ORDER BY createdAt DESC LIMIT 5
`)
console.log('\n=== 无码样本·夸克 ===')
for (const r of noCodeQuark) {
  console.log(`${r.title.slice(0, 45).padEnd(46)} ${r.url.slice(0, 55)}`)
}

await conn.end()
console.log('\n(done, 只读查询)')
