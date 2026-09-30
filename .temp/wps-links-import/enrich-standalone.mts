/**
 * wps 导入条目 TMDB 富化独立进程（脱离 dev 后端的内存任务——后端反复重启会杀掉
 * SequentialItemJob 的 in-memory 状态，故直连服务层在本进程跑批，本地补树 worker 同模式）
 *
 * 逻辑与 ItemEnrichJob.enrichOne 逐行同源：verified 跳过 / 非影视跳过 / enrichByTitle
 * 标题变体重试 / 命中回填元数据升 matched / 未命中记 notFound（状态只升不降）。
 * 处理集：本轮 wps 导入挂边的 matchStatus='pending' 条目（幂等，重跑只处理仍 pending 的）。
 *
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/wps-links-import/enrich-standalone.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(dir, '../../backend/apps/crossPlatformBackend')
const req = createRequire(path.resolve(appDir, 'package.json'))
req('dotenv').config({ path: path.resolve(appDir, '.env.development') })

const { default: db } = await import(pathToFileURL(path.resolve(appDir, 'src/config/db.ts')).href)
const { tmdbMetaService } = await import(pathToFileURL(path.resolve(appDir, 'src/service/Share/TmdbMetaService/index.ts')).href)
const { deriveTitleVariants } = await import(pathToFileURL(path.resolve(appDir, 'src/service/Share/ItemService/ItemEnrichJob.ts')).href)

const SHARE_MODEL = 'Share'
const ITEM_MODEL = 'ShareItem'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })

async function main() {
  const ShareItem = (db.models as any)[ITEM_MODEL]
  const Share = (db.models as any)[SHARE_MODEL]
  const { Op } = req('sequelize')

  const items: any[] = await ShareItem.findAll({
    where: {
      matchStatus: 'pending',
      id: {
        [Op.in]: req('sequelize').literal(
          `(SELECT DISTINCT itemId FROM share_item_map m JOIN share s ON s.id = m.shareId WHERE s.source = 'excel' AND s.createdAt >= DATE_SUB(NOW(), INTERVAL 24 HOUR))`
        ),
      },
    },
  })
  console.log(`[${ts()}] 待富化 pending 条目: ${items.length}`)

  let enriched = 0, notFound = 0, skipped = 0, failed = 0, done = 0
  for (const item of items) {
    done++
    try {
      if (item.kind !== 'movie' && item.kind !== 'tv') { skipped++; continue }
      let meta: any = null
      for (const variant of deriveTitleVariants(item.title)) {
        meta = await tmdbMetaService.enrichByTitle(variant)
        if (meta.tmdbId > 0 && !meta.notFound) break
      }
      if (meta && meta.tmdbId > 0 && !meta.notFound) {
        await item.update({
          externalSource: 'tmdb',
          externalId: String(meta.tmdbId),
          matchConfidence: 0.8,
          originalTitle: meta.originalTitle ?? null,
          year: meta.year ?? null,
          releaseDate: meta.releaseDate ?? null,
          posterPath: meta.posterPath ?? null,
          overview: meta.overview || null,
          voteAverage: meta.voteAverage ?? null,
          genres: meta.genres ?? [],
          matchStatus: 'matched',
        })
        enriched++
      } else {
        await item.update({ matchStatus: 'notFound' })
        notFound++
      }
    } catch (err: any) {
      failed++
      console.log(`[${ts()}] ✗ id=${item.id} ${String(err?.message || err).slice(0, 100)}`)
    }
    if (done % 20 === 0) console.log(`[${ts()}] [${done}/${items.length}] 成功 ${enriched} / 未命中 ${notFound} / 跳过 ${skipped} / 失败 ${failed}`)
    await sleep(300)
  }
  console.log(`[${ts()}] 富化完成: 成功 ${enriched} / 未命中 ${notFound} / 跳过 ${skipped} / 失败 ${failed}，共 ${done}`)
  await (db as any).sequelize?.close?.().catch?.(() => {})
  process.exit(0)
}

main().catch((e) => { console.error('[fatal]', e); process.exit(1) })
