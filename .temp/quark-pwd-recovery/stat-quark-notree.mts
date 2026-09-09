/** 只读统计：夸克资源"无文件树"分布（demo 目标集确认） */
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

const NOTREE = `(fileTree IS NULL OR JSON_EXTRACT(fileTree, '$.tree') IS NULL)`

// 1. 夸克总览：有树/无树 × 有码/无码
const [overview]: any = await conn.query(`
  SELECT COUNT(*) AS total,
         SUM(CASE WHEN NOT(${NOTREE}) THEN 1 ELSE 0 END) AS hasTree,
         SUM(CASE WHEN ${NOTREE} THEN 1 ELSE 0 END) AS noTree,
         SUM(CASE WHEN ${NOTREE} AND (extractCode IS NULL OR extractCode = '') THEN 1 ELSE 0 END) AS noTreeNoCode,
         SUM(CASE WHEN ${NOTREE} AND extractCode IS NOT NULL AND extractCode != '' THEN 1 ELSE 0 END) AS noTreeHasCode
  FROM share WHERE deletedAt IS NULL AND platform = 'QUARK'
`)
const o = overview[0]
console.log('=== 夸克总览（未删除） ===')
console.log(`总 ${o.total} | 有树 ${o.hasTree} | 无树 ${o.noTree}（无码 ${o.noTreeNoCode} / 有码 ${o.noTreeHasCode}）`)

// 2. 无树条目的 linkStatus 分布
const [byStatus]: any = await conn.query(`
  SELECT linkStatus, COUNT(*) AS n FROM share
  WHERE deletedAt IS NULL AND platform = 'QUARK' AND ${NOTREE}
  GROUP BY linkStatus ORDER BY n DESC
`)
console.log('\n=== 无树条目 linkStatus 分布（0未检测/1有效/2失效/3异常） ===')
for (const r of byStatus) console.log(`linkStatus=${r.linkStatus} → ${r.n} 条`)

// 3. 无树条目的 linkCheckReason 分布（确认多少是"需提取码"）
const [byReason]: any = await conn.query(`
  SELECT COALESCE(linkCheckReason, '(NULL)') AS reason, COUNT(*) AS n FROM share
  WHERE deletedAt IS NULL AND platform = 'QUARK' AND ${NOTREE}
  GROUP BY reason ORDER BY n DESC LIMIT 12
`)
console.log('\n=== 无树条目 linkCheckReason 分布 ===')
for (const r of byReason) console.log(`${String(r.n).padStart(4)} | ${String(r.reason).slice(0, 60)}`)

// 4. 处理目标样本：无树 + 无码 + 活着（linkStatus=1）
const [targets]: any = await conn.query(`
  SELECT id, title, url, linkCheckReason, createdAt FROM share
  WHERE deletedAt IS NULL AND platform = 'QUARK' AND ${NOTREE}
    AND (extractCode IS NULL OR extractCode = '') AND linkStatus = 1
  ORDER BY createdAt DESC LIMIT 15
`)
console.log(`\n=== 无树+无码+活着 样本（前 15，共 ${(await conn.query(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND platform='QUARK' AND ${NOTREE} AND (extractCode IS NULL OR extractCode='') AND linkStatus=1`))[0][0].n} 条） ===`)
for (const r of targets) {
  console.log(`[${r.id.slice(0, 8)}] ${String(r.title).slice(0, 40)}`)
  console.log(`    ${r.url.slice(0, 80)} | ${String(r.linkCheckReason || '').slice(0, 40)}`)
}

await conn.end()
console.log('\n(done, 只读查询)')
