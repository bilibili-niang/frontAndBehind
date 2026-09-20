/**
 * RAWG 富化端到端验证：gameProvider.search 直调（cron_config key + 反代 + /api/games 路径全链路）。
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/test-rawg-provider.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

// 先初始化 db（configRepo.getJson 依赖连接），再加载 provider
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate?.()

const { gameProvider } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/gameProvider.js'
)

const result = await gameProvider.search('The Last of Us', 'multi', 1)
console.log(`结果数 ${result.results.length}（total ${result.totalResults}）`)
for (const r of result.results.slice(0, 3)) {
  console.log(`  - ${r.title} | id=${r.externalId} | ${r.releaseDate ?? r.year ?? ''}`)
}

process.exit(0)
