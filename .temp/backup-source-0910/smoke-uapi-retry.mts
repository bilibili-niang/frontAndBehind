/**
 * UAPI 重试链路冒烟：直调 provider.search 验证 key 生效 + 5xx 重试包装可用。
 * 需 CRON key 已在 cron_config（生产库）。
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
await import('@/config/db')
const CronConfigRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository')).default
const mod = await import('../../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider')
const UapiProvider = (mod as any).UapiProvider || (mod as any).default
const repo = new CronConfigRepository()
const providers = await repo.getJson<any[]>('pan_crawl_search_providers', [])
const uapi = providers.find(p => p.type === 'uapi')
const provider = new UapiProvider({ apiKey: uapi.config.apiKey })
const result = await provider.search('肖申克的救赎', 1)
console.log(`搜索成功: ${result.results.length} 条结果，前 3 条:`)
for (const r of result.results.slice(0, 3)) console.log(`  - ${String(r.title).slice(0, 40)} | ${String(r.url).slice(0, 60)}`)
process.exit(0)
