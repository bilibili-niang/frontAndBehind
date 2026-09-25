/** 临时：核对四个条目状态与该资源边 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

const SHARE = '14466e0a17f9431ab48f537d20b625cb'

async function main() {
  const ShareItemMap = (db as any).models.ShareItemMap
  const ShareItem = (db as any).models.ShareItem
  const { Op } = requireFromApp('sequelize')
  const items = (await ShareItem.findAll({
    where: { externalSource: 'tmdb', externalId: { [Op.in]: ['128144', '107164', '155256', '592'] } },
    raw: true
  })) as any[]
  for (const it of items) {
    const edges = (await ShareItemMap.findAll({ where: { itemId: it.id }, raw: true })) as any[]
    console.log(`${it.title} (tmdb ${it.externalId}) | itemId=${String(it.id).slice(0, 8)} | 边数=${edges.length} | 本资源有边=${edges.some((e) => e.shareId === SHARE)}`)
  }
  const shareEdges = (await ShareItemMap.findAll({ where: { shareId: SHARE }, raw: true })) as any[]
  console.log(`该资源边 ${shareEdges.length} 条：`)
  for (const e of shareEdges) {
    const it = await ShareItem.findByPk(e.itemId, { raw: true })
    console.log(`  ${it?.title} | 证据: ${JSON.stringify((e.evidence || {}).paths || []).slice(0, 80)}`)
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
