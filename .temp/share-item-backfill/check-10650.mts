/** 核对 tmdb 10650 与 1286399 的详情（拨云见日二选一甄别） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')

async function main() {
  for (const id of ['10650', '1286399']) {
    for (const type of ['movie', 'tv']) {
      try {
        const d = await tmdbMetaService.tmdbGet(`/3/${type}/${id}`, { language: 'zh-CN' })
        console.log(`${type}/${id}:`, String(d.name || d.title || '').slice(0, 30), '| year:', String(d.first_air_date || d.release_date || '').slice(0, 4), '| overview:', (d.overview || '').slice(0, 60))
        break
      } catch { /* 试下一个 type */ }
    }
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
