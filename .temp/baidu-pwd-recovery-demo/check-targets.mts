/**
 * 只读核实：批量找回的目标清单规模 + UAPI provider 配置可用性
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/baidu-pwd-recovery-demo/check-targets.mts
 */
const { default: dotenv } = await import('file:///R:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///R:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
})

const [targets]: any = await conn.query(`
  SELECT id, title, url, searchQuery, linkStatus, linkCheckReason, createdAt
  FROM share
  WHERE deletedAt IS NULL
    AND (extractCode IS NULL OR extractCode = '')
    AND url LIKE '%pan.baidu.com%'
    AND linkStatus = 1
  ORDER BY createdAt DESC
`)
console.log(`=== 批量找回目标（活着 & 无码 & 百度）：${targets.length} 条 ===`)
const titleCount = new Map<string, number>()
for (const r of targets) {
  const t = String(r.title || '(无标题)')
  titleCount.set(t, (titleCount.get(t) || 0) + 1)
  console.log(`${r.url}\n    title=${t.slice(0, 44)} | q=${String(r.searchQuery || '').slice(0, 36)} | ${r.createdAt}`)
}
console.log(`\n=== 标题去重后 ${titleCount.size} 个（同标题可共享搜索，省 UAPI 配额） ===`)
for (const [t, n] of titleCount) if (n > 1) console.log(`  ×${n} ${t.slice(0, 40)}`)

const [cfg]: any = await conn.query(`SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'`)
if (!cfg.length) {
  console.log('\n⚠️ cron_config 无 pan_crawl_search_providers 配置')
} else {
  const providers = JSON.parse(cfg[0].configValue)
  const uapi = providers.find((p: any) => p.type === 'uapi')
  if (!uapi) console.log('\n⚠️ providers 中无 uapi 类型')
  else console.log(`\nUAPI provider ✓ baseUrl=${uapi.config?.baseUrl || '(默认)'} apiKey=${uapi.config?.apiKey ? `len=${String(uapi.config.apiKey).length}` : '缺失'}`)
}
await conn.end()
