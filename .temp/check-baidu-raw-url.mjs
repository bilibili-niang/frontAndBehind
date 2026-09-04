/* 验证：百度链接是否来自 uapi 搜索接口的 snippet（而非页面 HTML） */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const dir = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(dir, '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(dir, '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

async function main() {
  const c = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [rows] = await c.query(`SELECT configValue FROM cron_config WHERE configKey='pan_crawl_search_providers' LIMIT 1`)
  await c.end()
  const uapi = JSON.parse(rows[0].configValue).find(p => p.type === 'uapi')

  const res = await fetch('https://uapis.cn/api/v1/search/aggregate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${uapi.config.apiKey}` },
    body: JSON.stringify({ query: '女子监狱 site:bt.sosoba.org', limit: 10, page: 1 }),
    signal: AbortSignal.timeout(20000)
  })
  const json = await res.json()
  const list = json.data?.results ?? json.results ?? []
  for (const it of list) {
    if (String(it.url).includes('6276')) {
      console.log('6276 的搜索结果原始数据:')
      console.log(JSON.stringify(it, null, 2))
    }
    const pan = /pan\.(baidu|xunlei)\.com\/s\/\w+/.exec(`${it.snippet || ''}`)
    if (pan) console.log(`⭐ snippet 含网盘链接: ${pan[0]} ← ${it.url}`)
  }
}
void main()
