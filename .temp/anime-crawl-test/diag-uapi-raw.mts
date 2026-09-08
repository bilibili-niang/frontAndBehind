/** 直接调 UAPI 聚合搜索打印原始返回，诊断 0 链接问题（apiKey 在 config 嵌套层） */
const { default: mysql } = await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST,
  port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME,
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME
})
const [rows] = await conn.query("SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'") as any[]
await conn.end()
const providers = JSON.parse(rows[0].configValue)
const uapi = providers.find((p: any) => p.type === 'uapi')
if (!uapi) { console.log('没找到 uapi provider'); process.exit(1) }
console.log('uapi provider:', uapi.id, '| enabled:', uapi.isEnabled, '| baseUrl:', uapi.config?.baseUrl || '(默认)', '| apiKey:', uapi.config?.apiKey ? `${String(uapi.config.apiKey).slice(0, 6)}***(len=${String(uapi.config.apiKey).length})` : '(空)')
const BASE = uapi.config?.baseUrl || 'https://uapis.cn/api/v1/search/aggregate'
const KEY = uapi.config?.apiKey || ''

const query = process.argv[2] || '从零开始的异世界生活'
console.log('\n搜索词:', query)
const res = await fetch(BASE, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${KEY}` },
  body: JSON.stringify({ query, limit: 10, page: 1, fetch_full: true })
})
console.log('HTTP', res.status)
const json = await res.json()
console.log('code:', json.code, '| message:', json.message || '')
const list = json.data?.results ?? json.results ?? []
console.log('结果数:', list.length)
for (const [i, r] of list.slice(0, 10).entries()) {
  const blob = JSON.stringify(r)
  const hasPan = /pan\.quark|pan\.baidu|alipan|aliyundrive|cloud\.189|caiyun/i.test(blob)
  console.log(`${i + 1}. ${String(r.title).slice(0, 40)} | ${String(r.url).slice(0, 70)} | 正文=${r.full_content?.length ?? 0}字 | 含盘链=${hasPan}`)
}
