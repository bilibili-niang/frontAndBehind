/** 抽样校验：库存 tmdb 条目 title+year → TMDB search 首条 id 是否一致（走 tmdbGet：fixedIp workaround）
 *  用法：... tmdb-verify-sample.mts [LIMIT=120] [SKIP=0]
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')

const LIMIT = Number(process.argv[2] ?? 120)
const SKIP = Number(process.argv[3] ?? 0)

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const rows = (await ShareItem.findAll({
    where: { externalSource: 'tmdb', matchStatus: { [Op.in]: ['matched', 'verified'] } },
    attributes: ['id', 'title', 'externalId', 'year', 'kind'],
    order: [['updatedAt', 'DESC']],
    limit: LIMIT,
    offset: SKIP,
    raw: true
  })) as any[]
  console.log('抽样', rows.length)
  let checked = 0, mismatch = 0, skipped = 0
  const mismatches: any[] = []
  for (const r of rows) {
    try {
      const type = r.kind === 'tv' ? 'tv' : 'multi'
      const d = await tmdbMetaService.tmdbGet(`/3/search/${type}`, {
        query: r.title,
        ...(r.year ? { year: String(r.year) } : {})
      })
      checked++
      const first = (d.results || [])[0]
      if (first && String(first.id) !== String(r.externalId)) {
        mismatch++
        mismatches.push({ title: r.title, year: r.year, itemId: String(r.id).slice(0, 8), storedId: r.externalId, tmdbFirst: first.id, tmdbName: (first.name || first.title || '').slice(0, 30) })
        console.log(`  [不一致] ${r.title} (${r.year}) 库:${r.externalId} vs TMDB:${first.id} ${first.name || first.title}`)
      }
    } catch (e) { skipped++; if (skipped <= 3) console.log('  [跳过]', (e as Error).message.slice(0, 60)) }
  }
  console.log(`检查 ${checked}（跳过 ${skipped}），不一致 ${mismatch}`)
  requireFromApp('fs').writeFileSync('tmdb-verify-sample-result.json', JSON.stringify(mismatches, null, 1))
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
