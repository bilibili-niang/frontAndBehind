/** 临时盘点脚本：item 化覆盖率（dev 库） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')

async function main() {
  const Share = (db as any).models.Share
  const ShareItem = (db as any).models.ShareItem
  const online = await Share.count({ where: { status: 0 } })
  const withTree = await Share.count({
    where: { status: 0, [Op.and]: [{ fileTree: { [Op.ne]: null } }, { 'fileTree.tree': { [Op.ne]: 'null' } }, { 'fileTree.tree': { [Op.ne]: null } }] }
  })
  const itemRows = await ShareItem.count()
  const itemShares = await ShareItem.count({ distinct: true, col: 'shareId' })
const { itemGroupKey } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey.js')
const allItems = await ShareItem.findAll({ raw: true })
const groups = new Set<string>()
for (const p of allItems as any[]) groups.add(itemGroupKey(p))
const kinds = await ShareItem.findAll({ attributes: ['kind'], group: 'kind', raw: true })
console.log(JSON.stringify({
  online,
  withTree,
  noTree: online - withTree,
  itemRows,
  itemShares,
  distinctGroups: groups.size,
  kinds: kinds.map((k: any) => k.kind)
}, null, 2))
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
