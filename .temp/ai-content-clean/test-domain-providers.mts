/**
 * 领域 API 富化端到端验证（T1 收尾）：googlebooks + rawg 双 provider 直调。
 * 验证链路：cron_config（host + apiKey）→ CF 反代 → 领域 API。
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/test-domain-providers.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

// 先初始化 db（configRepo 依赖连接），再加载 providers
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate?.()

const { searchBookMeta } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/googlebooksProvider.js'
)
const { gameProvider } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/gameProvider.js'
)

console.log('=== Google Books（searchBookMeta）===')
const book = await searchBookMeta('Re:ZERO Starting Life in Another World')
if (book) {
  console.log(`  ✓ ${book.title}${book.subtitle ? ' / ' + book.subtitle : ''}`)
  console.log(`    作者: ${book.authors.join(', ') || '—'} | 年份: ${book.year} | 出版社: ${book.publisher ?? '—'}`)
} else {
  console.log('  ✗ 未命中（或熔断中）')
}

console.log('=== RAWG（gameProvider.search）===')
const game = await gameProvider.search('Elden Ring', 'multi', 1)
const top = game.results[0]
if (top) {
  console.log(`  ✓ ${top.title} | id=${top.externalId}`)
} else {
  console.log('  ✗ 未命中（或熔断中）')
}

process.exit(0)
