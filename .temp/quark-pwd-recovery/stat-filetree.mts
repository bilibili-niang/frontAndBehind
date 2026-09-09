/** FR-1/S4 前置实测：share 表 fileTree 覆盖分布（按平台 × sourceType × linkStatus） */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const HAS_TREE = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`
const [byPlatform]: any = await conn.query(`
  SELECT platform, sourceType, COUNT(*) AS total,
         SUM(${HAS_TREE}) AS hasTree,
         SUM(CASE WHEN ${HAS_TREE} AND status=0 THEN 1 ELSE 0 END) AS hasTreeOnline
  FROM share WHERE deletedAt IS NULL GROUP BY platform, sourceType ORDER BY total DESC`)
console.log('=== 平台 × 来源：总量/有树/上架且有树 ===')
for (const r of byPlatform) console.log(`${r.platform.padEnd(10)} ${r.sourceType.padEnd(7)} 总${String(r.total).padStart(4)} 有树${String(r.hasTree).padStart(4)} 上架有树${String(r.hasTreeOnline).padStart(4)}`)
const [cEnd]: any = await conn.query(`
  SELECT COUNT(*) AS crawlOnline,
         SUM(CASE WHEN ${HAS_TREE} THEN 1 ELSE 0 END) AS crawlOnlineWithTree
  FROM share WHERE deletedAt IS NULL AND sourceType='crawl' AND status=0`)
console.log(`\nC 端现状（crawl+上架）: ${cEnd[0].crawlOnline} 条，其中有树 ${cEnd[0].crawlOnlineWithTree} 条 → FR-1 后首页可见 ${cEnd[0].crawlOnlineWithTree} 条（骤降 ${cEnd[0].crawlOnline - cEnd[0].crawlOnlineWithTree}）`)
const [manual]: any = await conn.query(`SELECT COUNT(*) AS n FROM share WHERE deletedAt IS NULL AND sourceType='manual'`)
console.log(`manual 总量: ${manual[0].n} 条（C 端列表现状已固定 sourceType=CRAWL，manual 本就不出现）`)
await conn.end()
