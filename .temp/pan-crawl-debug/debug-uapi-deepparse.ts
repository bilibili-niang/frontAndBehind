/**
 * 手动调 UapiProvider 搜索全链路（排查 429 / 提取 0 用）
 *
 * 做三件事：
 *   1. 裸打 aggregate 接口一次，打印原始 JSON 响应（429 时能看到 body 里的 code/message/额度细节）
 *   2. 走完整 UapiProvider.search（含站内搜索/deepParse）
 *   3. extractPanLinks 提取网盘链接
 *
 * ⚠️ key 直接从 DB cron_config.pan_crawl_search_providers.uapi 行抄出（用户明确要求，不脱敏）。
 *   DB 查：SELECT configValue FROM cron_config WHERE configKey='pan_crawl_search_providers'
 *
 * 用法（脚本内置 @/ 别名自解析，任意目录/IDE 直跑均可）：
 *  无参数 → 「假面骑士」第 1 页
 *   npx tsx .temp/debug-uapi-deepparse.ts [关键词] [页码]
 */

const UAPI_API_KEY = 'uapi-ewifjujsJtZ0_0P_KDJ3JCHBeC6R1hp77yWm8cUI'

const QUERY = process.argv[2] || '假面骑士'
const PAGE = Number(process.argv[3] || 1)

import path from 'node:path'
import Module from 'node:module'
import { createRequire } from 'node:module'

// ===== @/ 别名自解析 patch =====
const APP_SRC = path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', 'src')
const origResolve = (Module as any)._resolveFilename
;(Module as any)._resolveFilename = function (request: string, ...rest: any[]) {
  if (typeof request === 'string' && request.startsWith('@/')) {
    request = path.join(APP_SRC, request.slice(2))
  }
  return origResolve.call(this, request, ...rest)
}

const { UapiProvider } = require('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider')
const { extractPanLinks } = require('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor')

async function rawAggregate(apiKey: string) {
  console.log('===== 1. 裸打 aggregate（原始响应，鉴权 Bearer）=====')
  const res = await fetch('https://uapis.cn/api/v1/search/aggregate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      query: QUERY,
      limit: 50,
      page: PAGE
    })
  })
  console.log('HTTP', res.status, '| key:', apiKey.slice(0, 10) + '...' + apiKey.slice(-4))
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
  console.log(`关键词: "${QUERY}" 页: ${PAGE}`)
  console.log(`key（写死，不脱敏）: ${UAPI_API_KEY}`)

  await rawAggregate(UAPI_API_KEY)

  console.log('\n===== 2. UapiProvider.search 全链路（站内搜索 + deepParse）=====')
  const provider = new UapiProvider({
    apiKey: UAPI_API_KEY,
    limit: 50,
    deepParse: true,
    deepParseLimit: 6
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