/** 数据修复：拨云见日三胞胎条目收敛——同一分享被 10650(movie S0/S1) + 1286399 重复绑定。
 *  主绑定（tmdbMeta 指向）= 1286399（2024 内地版）；10650 两行为旧 film/map 残留（含 movie「S1」语义不通条目）。
 *  处置：10650 两条目的边若全指向该分享则删条目；有其他分享则仅删本分享的边。
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')

const TARGET_SHARE = process.argv[2] // 必填：分享完整 id
const STALE_EXTERNAL_ID = '10650'

async function main() {
  if (!TARGET_SHARE) { console.error('用法: ... check-duplicate-258196.mts <shareId>'); process.exit(1) }
  const ShareItem = (db as any).models.ShareItem
  const ShareItemMap = (db as any).models.ShareItemMap

  const staleItems = (await ShareItem.findAll({
    // 不按 kind 过滤（生产实测 10650:1 的 kind 可能非 movie 导致漏找，0925 踩坑）
    where: { externalSource: 'tmdb', externalId: STALE_EXTERNAL_ID, groupKey: { [Op.in]: [`e:tmdb:${STALE_EXTERNAL_ID}:0`, `e:tmdb:${STALE_EXTERNAL_ID}:1`] } },
    raw: true
  })) as any[]
  console.log(`待收敛条目 ${staleItems.length} 条`)
  for (const item of staleItems) {
    const edges = (await ShareItemMap.findAll({ where: { itemId: item.id }, raw: true })) as any[]
    const onlyTarget = edges.every((e) => String(e.shareId) === TARGET_SHARE)
    const targetEdge = edges.find((e) => String(e.shareId) === TARGET_SHARE)
    if (!targetEdge) { console.log(`  [跳过] ${item.groupKey} 无该分享的边`); continue }
    await ShareItemMap.destroy({ where: { id: targetEdge.id } })
    const left = await ShareItemMap.count({ where: { itemId: item.id } })
    if (left === 0 || onlyTarget) {
      await ShareItem.destroy({ where: { id: item.id } })
      console.log(`  [条目删除] ${item.groupKey}（边 ${edges.length} 条全部指向目标分享）`)
    } else {
      console.log(`  [仅删边] ${item.groupKey}（保留其他 ${left} 条边）`)
    }
  }
  // 终态：该分享剩余条目
  const left = (await ShareItemMap.findAll({ where: { shareId: TARGET_SHARE }, raw: true })).length
  console.log(`目标分享剩余边 ${left} 条`)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
