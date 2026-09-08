/**
 * 只读核对：动漫手动爬取任务的资源明细 + share 表落库情况
 */
/** 依赖在 backend workspace 根，.temp 下用绝对路径动态导入 */
const { default: mysql } = await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')

dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const BASE = 'http://localhost:30033/api'
const TASK_ID = 'a19b8e9d18f94bea9adfc848578a95b0'

async function main() {
  // 1. 资源列表完整 JSON
  const res = await fetch(`${BASE}/pan-crawl/resource?taskId=${TASK_ID}&current=1&size=50`)
  const json = await res.json()
  console.log('=== 资源列表完整记录 ===')
  for (const r of json?.data?.records || []) {
    console.log(JSON.stringify(r, null, 2))
  }

  // 2. share 表核对（该任务入库的 4 条）
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [shares] = await conn.query(
    'SELECT id, title, source_type, platform, url_hash, task_id, created_at FROM share WHERE task_id = ? ORDER BY created_at DESC',
    [TASK_ID]
  ) as any[]
  console.log(`\n=== share 表（task_id 关联）共 ${(shares as any).length} 条 ===`)
  for (const s of shares as any[]) {
    console.log(`- ${s.title} | platform=${s.platform} | sourceType=${s.source_type} | urlHash=${String(s.url_hash).slice(0, 16)}... | createdAt=${new Date(s.created_at).toLocaleString()}`)
  }
  await conn.end()
}

main().catch(e => { console.error('脚本异常:', e); process.exit(1) })
