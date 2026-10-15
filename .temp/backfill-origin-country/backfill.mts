/**
 * 出品国家回填 · share_film.originCountries（2026-10-15 国家筛选需求）
 *
 * 目标行：tmdbId>0 且 mediaType∈(movie,tv) 且 originCountries IS NULL。
 * 动作：tmdbGet 详情 → update originCountries（详情为单一事实来源）；
 *       同时同步 share.tmdbMeta.originCountry（同 tmdbId 的资源行，JSON_SET）。
 * 限速：单请求间隔 300ms；断点续跑：IS NULL 条件天然跳过已回填行。
 *
 * ⚠️ TMDB 仅生产服务器可直连（本地 DNS 污染）——本脚本须在服务器跑：
 *   cp .temp/backfill-origin-country/backfill.mts /opt/projects/frontAndBehind/backend/apps/crossPlatformBackend/.tmp-backfill.ts
 *   cd /opt/projects/frontAndBehind/backend/apps/crossPlatformBackend && sudo docker exec ... 或宿主机 node + ts-node
 *   （宿主机 node 有 backend/node_modules：npx ts-node --transpile-only --compiler-options '{...}' .tmp-backfill.ts）
 * 完成后 rm .tmp-backfill.ts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.production' })

process.env.DATABASE_HOST = process.env.DATABASE_HOST || '127.0.0.1'

const t0 = Date.now()
const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}][${((Date.now() - t0) / 60000).toFixed(0)}m] ${msg}`)
const BATCH = 50
const SLEEP_MS = 300

async function main() {
  requireFromApp('module-alias').addAliases({ '@': process.cwd() + '/src' })
  const db = (await import('./src/config/db')).default
  await db.authenticate()
  await db.addModels(Object.values(db.models))
  const { tmdbMetaService } = await import('./src/service/Share/TmdbMetaService/index.js')
  const svc: any = tmdbMetaService ?? (await import('./src/service/Share/TmdbMetaService/index.js')).default

  const [rows]: any[] = await db.query(
    `SELECT id, tmdbId, mediaType, title FROM share_film
     WHERE tmdbId > 0 AND mediaType IN ('movie','tv') AND originCountries IS NULL
     ORDER BY tmdbId ASC`
  )
  log(`待回填 ${rows.length} 行`)
  let ok = 0, empty = 0, fail = 0

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH)
    for (const row of batch) {
      try {
        const detail = await svc.tmdbGet(`/3/${row.mediaType}/${row.tmdbId}`, { language: 'zh-CN' })
        const countries: string[] = Array.isArray(detail?.origin_country) ? detail.origin_country : []
        await db.query(`UPDATE share_film SET originCountries = ? WHERE id = ?`, {
          replacements: [JSON.stringify(countries), row.id]
        })
        // 同 tmdbId 的资源行 tmdbMeta 补 originCountry（JSON_SET 幂等）
        await db.query(
          `UPDATE share SET tmdbMeta = JSON_SET(tmdbMeta, '$.originCountry', ?)
           WHERE tmdbId = ? AND tmdbMeta IS NOT NULL AND JSON_CONTAINS_PATH(tmdbMeta, 'one', '$.originCountry') = 0`,
          { replacements: [JSON.stringify(countries), row.tmdbId] }
        )
        countries.length ? (ok += 1) : (empty += 1)
      } catch (e: any) {
        fail += 1
        if (fail <= 5) log(`失败 tid=${row.tmdbId} ${row.title}: ${e.message}`)
      }
      await new Promise(r => setTimeout(r, SLEEP_MS))
    }
    log(`进度 ${Math.min(i + BATCH, rows.length)}/${rows.length}（ok=${ok} empty=${empty} fail=${fail}）`)
  }
  log(`✓ 完成：有国家 ${ok} / 无数据 ${empty} / 失败 ${fail}`)
  process.exit(0)
}

main().catch(e => { console.error(e); process.exit(1) })
