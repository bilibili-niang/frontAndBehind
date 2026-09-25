/** 临时：统计标题带季尾缀但 seasonNumber=0 的旧迁移条目（潜在重复卡） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const rows = (await ShareItem.findAll({
    where: { seasonNumber: 0, title: { [Op.regexp]: '(第[0-9一二三四五六七八九十]+季|第[0-9]+部|S[0-9]{1,2})$' } },
    attributes: ['id', 'title', 'groupKey', 'kind'],
    raw: true
  })) as any[]
  console.log('标题带季尾缀且 S0 的条目:', rows.length)
  for (const r of rows.slice(0, 8)) console.log('  ', r.title, '|', r.groupKey.slice(0, 30))
  await (db as any).close()
}
main().catch((e) => { console.error(e.message || e); process.exit(1) })
