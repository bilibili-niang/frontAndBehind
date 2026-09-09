/**
 * 调试：单条调 enrichByTitle 看真实报错（batchEnrich 失败但日志无详情）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-meta-backfill/debug-enrich-one.mts "标题"
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService')

const title = process.argv[2] || '曼达洛人'
try {
  const meta = await tmdbMetaService.enrichByTitle(title)
  console.log('成功:', JSON.stringify({ tmdbId: meta.tmdbId, title: meta.title, year: meta.year, notFound: (meta as any).notFound }, null, 2))
} catch (e: any) {
  console.error('失败:', e?.stack || e?.message || e)
}
process.exit(0)
