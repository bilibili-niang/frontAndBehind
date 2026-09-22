/**
 * 0922 T5.2 验证脚本：进程内验证 MetaCacheService 命中路径——
 * 1) 直接 put 一条伪造的正向 tmdb 缓存（q:铁血战士）
 * 2) 调用 TmdbMetaService.enrichByTitle('铁血战士')：应命中持久缓存立即返回（不打 TMDB），
 *    且 hitCount 0 → 1（公司网络 TMDB 今日 13s+/次，进程内跑规避 HTTP 15s 超时）
 * 3) 再调一次验证 hitCount 1 → 2
 * 跑法：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=development dotenv -e .env.development -- tsx ../../../.temp/meta-cache-verify/run.mts
 */
import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import { metaCacheService, metaCacheKeys } from '../../backend/apps/crossPlatformBackend/src/service/Share/MetaCacheService'
import { tmdbMetaService } from '../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService'
import TmdbMetaCache from '../../backend/apps/crossPlatformBackend/src/schema/share/TmdbMetaCache'

// 先导 config/db：把全部模型（含 TmdbMetaCache）注册进 sequelize 实例（模块加载时自鉴权）
await new Promise((r) => setTimeout(r, 800))
console.log('[0] config/db 已加载，模型已注册')

const key = metaCacheKeys.query('铁血战士')
const fakeMeta = {
  tmdbId: 999001,
  source: 'tmdb',
  mediaType: 'movie',
  title: '铁血战士（缓存验证用）',
  originalTitle: 'Cache Verify',
  releaseDate: '1987-06-12',
  year: 1987,
  posterPath: '/cache-verify.jpg',
  backdropPath: null,
  overview: 'T5.2 缓存命中验证',
  voteAverage: 7.2,
  genres: ['动作', '科幻'],
  retrievedAt: new Date().toISOString()
}

await metaCacheService.put('tmdb', key, 'multi', fakeMeta as any)
console.log('[1] put ok, key =', key)

const meta: any = await tmdbMetaService.enrichByTitle('铁血战士')
console.log('[2] enrichByTitle 返回:', meta?.title, '| tmdbId =', meta?.tmdbId, '| 来自缓存 =', meta?.tmdbId === 999001)

const row: any = await TmdbMetaCache.findOne({ where: { source: 'tmdb', cacheKey: key } })
console.log('[3] hitCount =', row?.hitCount, '（预期 1）')

const meta2: any = await tmdbMetaService.enrichByTitle('铁血战士')
const row2: any = await TmdbMetaCache.findOne({ where: { source: 'tmdb', cacheKey: key } })
console.log('[4] 第二次调用 hitCount =', row2?.hitCount, '（预期 2）| 仍返回缓存 =', meta2?.tmdbId === 999001)

// 清理验证数据
await TmdbMetaCache.destroy({ where: { source: 'tmdb', cacheKey: key } })
console.log('[5] 验证数据已清理')
process.exit(0)
