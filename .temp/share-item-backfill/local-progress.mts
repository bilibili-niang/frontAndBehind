/** 本地统计：有树/无树/已识别/待识别（dev 全量） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')

async function main() {
  const Share = (db as any).models.Share
  const ShareItemMap = (db as any).models.ShareItemMap
  const importTotal = await Share.count({ where: { sourceType: 'import' } })
  const importWithTree = await Share.count({
    where: { sourceType: 'import', fileTree: { [Op.ne]: null } }
  })
  const importWithItem = await Share.count({
    where: { sourceType: 'import' },
    include: [{ model: (db as any).models.ShareItemMap, as: undefined, where: {}, required: true, attributes: [] }]
  }).catch(() => 'n/a')
  const items = await (db as any).models.ShareItem.count()
  console.log(JSON.stringify({ importTotal, importWithTree, importWithItem, items }, null, 1))
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
