/**
 * 手动调 UapiProvider 搜索全链路（排查 429 / 提取 0 用）
 *
 * 做三件事：
 *   1. 裸打 aggregate 接口一次，打印原始 JSON 响应（429 时能看到 body 里的 code/message/额度细节）
 *   2. 走完整 UapiProvider.search（含站内搜索/deepParse）
 *   3. extractPanLinks 提取网盘链接
 *
 * key 来源：env UAPI_KEY 优先，否则自动读 DB cron_config.pan_crawl_search_providers 的 uapi 行
 *
 * 用法（脚本内置 @/ 别名自解析，任意目录/IDE 直跑均可，无需 tsconfig 配置）：
 *   npx tsx .temp/debug-uapi-deepparse.ts [关键词] [页码]
 *   WebStorm：直接右键 Run 即可（默认关键词「假面骑士」，页 1）
 */
import path from 'node:path'
import Module from 'node:module'
import {createRequire} from 'node:module'

// ===== @/ 别名自解析 patch（WebStorm/任意目录直跑都不依赖 tsconfig paths）=====
// 必须在 require app 模块之前执行；app 模块一律走下方 require()（TS import 会被编译提升到 patch 前）
const APP_SRC = path.resolve(__dirname, '..', 'backend', 'apps', 'crossPlatformBackend', 'src')
const origResolve = (Module as any)._resolveFilename
;(Module as any)._resolveFilename = function (request: string, ...rest: any[]) {
  if (typeof request === 'string' && request.startsWith('@/')) {
    request = path.join(APP_SRC, request.slice(2))
  }
  return origResolve.call(this, request, ...rest)
}

const backendRequire = createRequire(path.resolve(__dirname, '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({path: path.resolve(__dirname, '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development')})

const {UapiProvider} = require('../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider')
const {extractPanLinks} = require('../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor')

const QUERY = process.argv[2] || '假面骑士'
const PAGE = Number(process.argv[3] || 1)

/** 从 cron_config 读 uapi provider 的真实 apiKey */
async function loadUapiKey(): Promise<string> {
  if (process.env.UAPI_KEY) return process.env.UAPI_KEY
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    charset: 'utf8mb4'
  })
  const [rows] = await conn.query(
    `SELECT configValue
     FROM cron_config
     WHERE configKey = 'pan_crawl_search_providers' LIMIT 1`
  ) as any[]
  await conn.end()
  const providers = JSON.parse(rows[0]?.configValue || '[]')
  const uapi = providers.find((p: any) => p.type === 'uapi')
  return uapi?.config?.apiKey || ''
}

async function rawAggregate(apiKey: string) {
  console.log('===== 1. 裸打 aggregate（原始响应）=====')
  const res = await fetch('https://uapis.cn/api/v1/search/aggregate', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      query: QUERY,
      key: apiKey,
      limit: 100,
      page: PAGE
    })
  })
  console.log('res============>')
  console.log(res)
  console.log('HTTP', res.status, '| key:', apiKey.slice(0, 6) + '...' + apiKey.slice(-4))
  const text = await res.text()
  try {
    const json = JSON.parse(text)
    const list = json?.data?.results ?? json?.results ?? []
    console.log('code:', json?.code, '| message:', json?.message, '| results:', list.length)
    for (const r of list.slice(0, 5)) console.log('  -', (r.title || '').slice(0, 40), '|', (r.url || '').slice(0, 60))
    if (json?.data?.sources) console.log('  sources:', JSON.stringify(json.data.sources))
  } catch {
    console.log('非 JSON 响应:', text.slice(0, 400))
  }
}

const main = async () => {
  const apiKey = await loadUapiKey()
  if (!apiKey) throw new Error('DB 里找不到 uapi provider 的 apiKey（cron_config.pan_crawl_search_providers）')
  console.log(`关键词: "${QUERY}" 页: ${PAGE}`)

  await rawAggregate(apiKey)

  console.log('\n===== 2. UapiProvider.search 全链路（站内搜索 + deepParse）=====')
  const provider = new UapiProvider({
    apiKey,
    limit: 10,
    deepParse: true,
    deepParseLimit: 3
  })
  const page = await provider.search(QUERY, PAGE)
  console.log(JSON.stringify(page, null, 2))

  console.log('\n===== 3. extractPanLinks 提取 =====')
  const links = extractPanLinks(page.results)
  console.log(JSON.stringify(links, null, 2))
}

main().catch(e => {
  console.error('ERR', e)
  process.exit(1)
})
