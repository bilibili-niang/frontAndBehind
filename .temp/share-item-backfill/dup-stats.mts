/** 临时：share_item 重复度盘点（只读）——同一逻辑条目在多少个资源里各占一行 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { itemGroupKey } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey.js')

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const rows = (await ShareItem.findAll({ raw: true })) as any[]
  const groups = new Map<string, any[]>()
  for (const r of rows) {
    const k = itemGroupKey(r)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(r)
  }
  const dist = { '1行': 0, '2-4行': 0, '5行及以上': 0 }
  const top = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 8)
  for (const g of groups.values()) {
    if (g.length === 1) dist['1行']++
    else if (g.length <= 4) dist['2-4行']++
    else dist['5行及以上']++
  }
  // 元数据分歧：同组内 externalId 或 posterPath 不一致的组数
  let idDivergence = 0
  let posterDivergence = 0
  for (const g of groups.values()) {
    const ids = new Set(g.map((r) => `${r.externalSource}:${r.externalId}`))
    const posters = new Set(g.map((r) => r.posterPath || ''))
    if (ids.size > 1) idDivergence++
    if (posters.size > 1) posterDivergence++
  }
  console.log(JSON.stringify({
    totalRows: rows.length,
    distinctGroups: groups.size,
    avgRowsPerGroup: (rows.length / groups.size).toFixed(2),
    distribution: dist,
    idDivergenceGroups: idDivergence,
    posterDivergenceGroups: posterDivergence,
    top: top.map(([k, g]) => ({ key: k, rows: g.length, title: g[0].title, ids: [...new Set(g.map((r) => `${r.externalSource}:${r.externalId}`))] }))
  }, null, 1))
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
