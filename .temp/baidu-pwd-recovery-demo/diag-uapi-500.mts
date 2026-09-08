/** 诊断 UAPI 500：不同 query 形态 + 重试 */
const { default: dotenv } = await import('file:///Z:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///Z:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'Z:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'`)
await conn.end()
const providers = JSON.parse(rows[0].configValue)
const uapi = providers.find((p: any) => p.type === 'uapi')
const apiKey = uapi.config?.apiKey

const tryQuery = async (label: string, query: string) => {
  try {
    const res = await fetch(uapi.config?.baseUrl || 'https://uapis.cn/api/v1/search/aggregate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, limit: 5, page: 1, fetch_full: true })
    })
    if (!res.ok) { console.log(`${label}: HTTP ${res.status}`); return null }
    const json: any = await res.json()
    const list = json.data?.results ?? json.results ?? []
    console.log(`${label}: OK ${list.length} 条`)
    return list
  } catch (e: any) { console.log(`${label}: 异常 ${e.message}`); return null }
}

await tryQuery('A.完整URL ', 'https://pan.baidu.com/s/1NimQYb08TqXWjgJqH3efWQ')
await new Promise(r => setTimeout(r, 2000))
await tryQuery('B.裸surl  ', 'pan.baidu.com/s/1NimQYb08TqXWjgJqH3efWQ')
await new Promise(r => setTimeout(r, 2000))
await tryQuery('C.简单词  ', '曼达洛人 百度网盘 提取码')
