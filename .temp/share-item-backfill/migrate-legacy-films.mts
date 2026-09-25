/**
 * 旧 LLM 识别数据迁移：share_film × share_film_map → share_item + share_item_map
 *
 * 背景（0925 用户问「旧数据尤其 LLM 内容识别的处理了没」）：item 化前旧三级模型的
 * 识别结果持久化在 film/map 两表（dev 5868/9864、覆盖 3260 资源，其中 3102 资源在新
 * 模型下零条目）。works JSON 落库前被剥离（P5-8.8），film/map 就是唯一持久化来源——
 * 迁移 = 重放，不需要重跑 LLM。
 *
 * 逻辑：按 shareId 分组遍历 map 边 × film 行 → 组装 works（tmdbId/title/season/evidence
 * 齐全，无需刮削）→ shareItemService.upsertItemsFromWorks（groupKey 幂等：已迁移的自
 * 动 no-op/并边）。tmdbId<=0 的旧未命中行跳过（低质量规则猜测，不造 t: 噪音条目）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/migrate-legacy-films.mts --dry
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/migrate-legacy-films.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })

const DRY = process.argv.includes('--dry')
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')

async function main() {
  const ShareFilmMap = (db as any).models.ShareFilmMap
  const ShareFilm = (db as any).models.ShareFilm
  const ShareItem = (db as any).models.ShareItem

  const maps = (await ShareFilmMap.findAll({
    attributes: ['shareId', 'filmId', 'evidence', 'isPrimary'],
    raw: true
  })) as any[]
  const filmIds = [...new Set(maps.map((m) => String(m.filmId)))]
  const films = (await ShareFilm.findAll({
    where: { id: { [Op.in]: filmIds } },
    attributes: ['id', 'title', 'tmdbId', 'mediaType', 'seasonNumber', 'year', 'posterPath', 'overview', 'voteAverage', 'genres', 'contentTypeSource', 'contentConfidence'],
    raw: true
  })) as any[]
  const filmById = new Map(films.map((f) => [String(f.id), f]))
  console.log(`旧数据：map 边 ${maps.length} 条 / film ${filmIds.length} 部${DRY ? '（dry 不写库）' : ''}`)

  // 按 share 分组组装 works
  const worksByShare = new Map<string, any[]>()
  let skippedNoFilm = 0
  let skippedNoTmdb = 0
  for (const m of maps) {
    const film = filmById.get(String(m.filmId))
    if (!film) { skippedNoFilm++; continue }
    if (!(Number(film.tmdbId) > 0)) { skippedNoTmdb++; continue }
    const paths = film ? ((m.evidence?.paths ?? []) as string[]) : []
    const work = {
      title: film.title,
      mediaType: film.mediaType,
      seasonNumber: Number(film.seasonNumber) > 0 ? Number(film.seasonNumber) : 0,
      tmdbId: Number(film.tmdbId),
      source: 'tmdb',
      year: film.year ?? null,
      posterPath: film.posterPath ?? null,
      overview: film.overview || null,
      voteAverage: film.voteAverage ?? null,
      genres: Array.isArray(film.genres) ? film.genres : null,
      contentTypeSource: film.contentTypeSource ?? null,
      contentConfidence: film.contentConfidence ?? null,
      // 证据：map.evidence.paths 逐条都挂（一 works 多路径证据场景）
      evidence: paths.length ? (paths.length === 1 ? paths[0] : paths.join(' | ')) : null,
    }
    const arr = worksByShare.get(String(m.shareId)) ?? []
    arr.push(work)
    worksByShare.set(String(m.shareId), arr)
  }
  console.log(`可迁移资源 ${worksByShare.size} 个（跳过无 film ${skippedNoFilm} / 无 tmdbId ${skippedNoTmdb} 条边）`)

  if (DRY) {
    // dry：对每条 work 算 groupKey，统计 将新建条目 / 命中既有条目
    const { itemGroupKey } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey.js')
    const existing = new Set((await ShareItem.findAll({ attributes: ['groupKey'], raw: true })).map((r: any) => r.groupKey))
    const wouldCreateKeys = new Set<string>()
    let wouldHit = 0
    for (const works of worksByShare.values()) {
      for (const w of works) {
        const gk = itemGroupKey({ title: w.title, kind: w.mediaType, seasonNumber: w.seasonNumber, externalSource: 'tmdb', externalId: String(w.tmdbId) })
        if (existing.has(gk)) wouldHit++
        else { wouldCreateKeys.add(gk) }
      }
    }
    console.log(`[dry] 命中既有条目 ${wouldHit} 次；将新建条目（去重后）${wouldCreateKeys.size} 个`)
    await (db as any).close()
    return
  }

  let done = 0
  for (const [shareId, works] of worksByShare) {
    await shareItemService.syncShareItems(shareId, null, works)
    done++
    if (done % 300 === 0) console.log(`  进度 ${done}/${worksByShare.size}`)
  }
  const totalItems = await ShareItem.count()
  console.log(`迁移完成：资源 ${done} 个，share_item 总数 ${totalItems}`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
