/** 临时：列出 t: 键条目 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const { Op } = requireFromApp('sequelize')
  const rows = (await ShareItem.findAll({ where: { groupKey: { [Op.like]: 't:%' } }, attributes: ['groupKey', 'title', 'kind', 'seasonNumber'], raw: true })) as any[]
  for (const r of rows) console.log(r.groupKey, '|', r.title)
  console.log('t: 条目总数:', rows.length)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
