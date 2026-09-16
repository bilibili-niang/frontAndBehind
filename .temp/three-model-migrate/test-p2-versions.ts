// P2 灰度对账：同一 tmdbId 下 legacy JSON 口径 vs map 口径的版本集对比
import ShareRepository from '@/repository/ShareRepository'
import db from '@/config/db'

async function main() {
  await db.authenticate()
  const repo = new ShareRepository()
  // 抽样：热门多版本 + tv 多季 + 单版本，覆盖三种形态
  const samples = [1417, 1396, 557, 324857, 72705]
  let allMatch = true
  for (const tid of samples) {
    const legacy = await repo.findWorkVersionRows(tid)
    const viaMap = await repo.findWorkVersionRowsViaMap(tid)
    const legacyIds = legacy.map((r: any) => r.id).sort()
    const mapIds = viaMap.map((r: any) => r.id).sort()
    const same = JSON.stringify(legacyIds) === JSON.stringify(mapIds)
    if (!same) allMatch = false
    const onlyLegacy = legacyIds.filter((id: string) => !mapIds.includes(id)).length
    const onlyMap = mapIds.filter((id: string) => !legacyIds.includes(id)).length
    console.log(`tid=${tid}: legacy ${legacyIds.length} 个 | map ${mapIds.length} 个 ${same ? '✅一致' : `❌差异（legacy独有${onlyLegacy}/map独有${onlyMap}）`}`)
  }
  console.log(allMatch ? '\n✅ 灰度对账通过：两口径版本集全等，可切 THREE_MODEL_READ=map' : '\n❌ 存在口径差异，切读前需排查')
  await db.close()
}

main().catch(e => { console.error('FAILED:', e.message); process.exit(1) })
