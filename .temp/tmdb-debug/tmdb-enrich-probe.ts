/**
 * 探针：直测 TmdbMetaService.enrichByTitle 网络通路
 * 用法：cd backend/apps/crossPlatformBackend && dotenv -e .env.development -- npx tsx ../../.temp/tmdb-enrich-probe.ts
 */
import { tmdbMetaService } from '@/service/Share/TmdbMetaService'

async function main() {
  const titles = ['袒露', '流浪地球2', '4K蓝光中字｜某某资源组']
  for (const t of titles) {
    const start = Date.now()
    try {
      const meta = await tmdbMetaService.enrichByTitle(t)
      console.log(
        `[probe] "${t}" (${Date.now() - start}ms) →`,
        meta.notFound ? 'NOT_FOUND' : `${meta.title} / ${meta.mediaType} / ${meta.year} / poster=${meta.posterPath}`
      )
    } catch (e: any) {
      console.error(`[probe] "${t}" (${Date.now() - start}ms) FAIL:`, e?.message)
    }
  }
  process.exit(0)
}

void main()
