/** 诊断：反搜结果的正文形态——盘链在收录页里是怎么被写的 */
const { default: dotenv } = await import('file:///R:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///R:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
})
const [rows]: any = await conn.query(`SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'`)
await conn.end()
const uapi = JSON.parse(rows[0].configValue).find((p: any) => p.type === 'uapi')
const apiKey = uapi.config?.apiKey

const TARGET_SURL = 'NimQYb08TqXWjgJqH3efWQ'
const res = await fetch(uapi.config?.baseUrl || 'https://uapis.cn/api/v1/search/aggregate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify({ query: 'https://pan.baidu.com/s/1NimQYb08TqXWjgJqH3efWQ', limit: 10, page: 1, fetch_full: true })
})
console.log('HTTP', res.status)
const json: any = await res.json()
const list = json.data?.results ?? json.results ?? []
console.log(`返回 ${list.length} 条\n`)
for (const it of list) {
  const content = it.full_content || it.snippet || ''
  const hasSurl = content.includes(TARGET_SURL)
  const hasPwd = /[?&]pwd=/.test(content)
  const hasCodeText = /提取码|访问码|密码/.test(content)
  console.log(`- ${it.url.slice(0, 75)}`)
  console.log(`  title=${(it.title || '').slice(0, 50)} | 正文len=${content.length} | 含surl=${hasSurl} | 含pwdQuery=${hasPwd} | 含提取码字样=${hasCodeText}`)
  if (hasCodeText) {
    const idx = content.search(/提取码|访问码|密码/)
    console.log(`  码上下文: …${content.slice(Math.max(0, idx - 100), idx + 60).replace(/\s+/g, ' ')}…`)
  }
  if (hasSurl) {
    const i2 = content.indexOf(TARGET_SURL)
    console.log(`  surl上下文: …${content.slice(Math.max(0, i2 - 120), i2 + 130).replace(/\s+/g, ' ')}…`)
  }
}
