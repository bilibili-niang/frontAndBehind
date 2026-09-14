/**
 * 探针:实测 TmdbIngestService 只读方法(getLiveProgress / hasRunningRound)。
 * 只读不写库,验证 import 链、@/ 别名解析、SQL 与真实远程数据。
 * 运行:cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/pancrawl-ingest-status/probe-service.mts
 */
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const requireApp = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
requireApp('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

const { tmdbIngestService } = await import(
  pathToFileURL('R:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/PanCrawl/TmdbIngestService.ts').href
)

const running = await tmdbIngestService.hasRunningRound()
console.log('[probe] hasRunningRound =', running)
const progress = await tmdbIngestService.getLiveProgress()
console.log('[probe] getLiveProgress =', JSON.stringify(progress))
process.exit(0)
