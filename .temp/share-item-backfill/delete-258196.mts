/** 删除幽灵条目：费城永远阳光灿烂 movie tmdb 258196（错误匹配残留） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const ShareItemMap = (db as any).models.ShareItemMap
  const item = (await ShareItem.findOne({
    where: { externalSource: 'tmdb', externalId: '258196', kind: 'movie' },
    raw: true
  })) as any
  if (!item) { console.log('条目不存在（可能已删）'); await (db as any).close(); return }
  const edges = (await ShareItemMap.findAll({ where: { itemId: item.id }, raw: true })) as any[]
  console.log(`条目「${item.title}」(tmdb 258196) 边 ${edges.length} 条:`, edges.map((e) => String(e.shareId).slice(0, 8)))
  await ShareItemMap.destroy({ where: { itemId: item.id } })
  await ShareItem.destroy({ where: { id: item.id } })
  console.log('已删除条目+全部边')
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
