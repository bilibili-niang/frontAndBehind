/** 临时：量化旧 film/map 识别数据与 item 模型的迁移缺口 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

async function main() {
  const ShareFilmMap = (db as any).models.ShareFilmMap
  const ShareFilm = (db as any).models.ShareFilm
  const ShareItemMap = (db as any).models.ShareItemMap
  const filmRows = await ShareFilm.count()
  const mapRows = await ShareFilmMap.count()
  const mapShares = await ShareFilmMap.count({ distinct: true, col: 'shareId' })
  const mapShareIds = (await ShareFilmMap.findAll({ attributes: ['shareId'], group: 'shareId', raw: true })).map((r: any) => r.shareId)
  const itemShareIds = new Set((await ShareItemMap.findAll({ attributes: ['shareId'], group: 'shareId', raw: true })).map((r: any) => r.shareId))
  const gap = mapShareIds.filter((id: string) => !itemShareIds.has(id))
  const sampleFilm = await ShareFilm.findOne({ raw: true })
  const sampleMap = await ShareFilmMap.findOne({ raw: true })
  console.log(JSON.stringify({
    filmRows, mapRows, mapShares, gapShares: gap.length,
    filmFields: sampleFilm ? Object.keys(sampleFilm) : null,
    filmSample: sampleFilm ? { title: sampleFilm.title, tmdbId: sampleFilm.tmdbId, mediaType: sampleFilm.mediaType, year: sampleFilm.year, seasonNumber: (sampleFilm as any).seasonNumber } : null,
    mapSample: sampleMap ? { shareId: String(sampleMap.shareId).slice(0, 8), seasonNumber: sampleMap.seasonNumber, evidence: sampleMap.evidence, isPrimary: sampleMap.isPrimary } : null,
  }, null, 1))
  await (db as any).close()
}
main().catch((e) => { console.error(e.message || e); process.exit(1) })
