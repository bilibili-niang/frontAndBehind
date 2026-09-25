/** 数据修复②：14466e0a 资源的证据路径系统校正 + 错绑清理 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')

const SHARE = '14466e0a17f9431ab48f537d20b625cb'
const PREFIX = '【S码获取更多资源】最全影视网盘资源'

async function main() {
  const Share = (db as any).models.Share
  const ShareItemMap = (db as any).models.ShareItemMap
  const ShareItem = (db as any).models.ShareItem
  const share = await Share.findByPk(SHARE, { attributes: ['fileTree'] })
  const tree = (share!.get({ plain: true }).fileTree || {}).tree || {}

  // 真实路径集（小写）
  const realPaths = new Set<string>()
  const walk = (node: any, prefix: string) => {
    for (const c of node?.children ?? []) {
      const p = prefix ? `${prefix}/${c.name}` : String(c.name)
      realPaths.add(p.toLowerCase())
      if (c.type === 'dir') walk(c, p)
    }
  }
  walk(tree, '')

  const edges = (await ShareItemMap.findAll({ where: { shareId: SHARE }, raw: true })) as any[]
  console.log(`该资源边 ${edges.length} 条，逐条校正证据：`)
  for (const edge of edges) {
    const item = await ShareItem.findByPk(edge.itemId, { raw: true })
    if (!item) continue
    const oldPaths: string[] = (edge.evidence?.paths ?? []) as string[]
    if (!oldPaths.length) { console.log(`  [跳过-无证据] ${item.title}`); continue }
    const corrected: string[] = []
    for (const p of oldPaths) {
      const lower = String(p).toLowerCase()
      if (realPaths.has(lower)) { corrected.push(p); continue }
      // 候选1：补根前缀；候选2：真实树里按尾段匹配
      const withPrefix = `${PREFIX}/${p}`
      if (realPaths.has(withPrefix.toLowerCase())) { corrected.push(withPrefix); continue }
      const tail = lower.split('/').pop()!
      const hit = [...realPaths].find((rp) => rp.endsWith('/' + tail) || rp === tail)
      if (hit) { corrected.push(hit); continue }
      console.log(`  [证据失效] ${item.title} ← ${p}`)
    }
    // 错绑判定：证据一条都校正不回来 → 该边是错绑（如 超人→古堡守灵人目录）
    if (!corrected.length) {
      console.log(`  [错绑边删除] ${item.title}（原证据全部失效）`)
      await ShareItemMap.destroy({ where: { id: edge.id } })
      continue
    }
    const merged = JSON.stringify({ ...(edge.evidence || {}), paths: corrected })
    if (merged !== JSON.stringify(edge.evidence)) {
      await ShareItemMap.update({ evidence: { ...(edge.evidence || {}), paths: corrected } }, { where: { id: edge.id } })
      console.log(`  [证据校正] ${item.title}: ${corrected.length}/${oldPaths.length} 条路径有效`)
    }
    // 边删光后条目成孤儿 → 删除（闪电战士这类 ver=1 错绑条目）
    const left = await ShareItemMap.count({ where: { itemId: edge.itemId } })
    if (left === 0) {
      console.log(`  [孤儿条目删除] ${item.title}（${item.groupKey}）`)
      await ShareItem.destroy({ where: { id: edge.itemId } })
    }
  }

  const rows = await shareItemService.listShareItems(SHARE)
  console.log(`\n修复后条目 ${rows.length} 条：`)
  for (const r of rows as any[]) {
    console.log(`  ${r.title} | ${r.externalSource}:${r.externalId} | 证据: ${JSON.stringify((r.evidence || {}).paths || []).slice(0, 80)}`)
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
