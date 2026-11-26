import path from 'node:path'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
process.chdir(appDir)
const envText = readFileSync(path.join(appDir, '.env'), 'utf8')
for (const line of envText.split(/\r?\n/)) {
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
    const i = line.indexOf('=')
    const k = line.slice(0, i).trim(); const v = line.slice(i + 1).trim()
    if (!process.env[k]) process.env[k] = v
  }
}
const imp = async (p: string) => import(new URL('file:///' + path.join(appDir, p).replace(/\\/g, '/')).href)
// 先触发 db 初始化（sequelize-typescript addModels），否则 Model 未初始化
await imp('src/config/db.ts')
const shareItemMod: any = await imp('src/schema/share/ShareItem.ts')
const ShareItem: any = shareItemMod.ShareItem ?? shareItemMod.default
import { createRequire } from 'node:module'
const req2 = createRequire(path.join(appDir, 'package.json'))
const { Op } = req2('sequelize')
let shareItemService: any = null
try {
  const m: any = await imp('src/service/Share/ItemService/index.ts')
  shareItemService = m.shareItemService ?? m.default ?? null
} catch { shareItemService = null }
if (!shareItemService?.listEdgesByItemIds) { console.log('[2] shareItemService.listEdgesByItemIds 不可用'); process.exit(0) }
const workKey = 'e:tmdb:940721'
// 1. memberItems
const memberItems = await ShareItem.findAll({
  where: { groupKey: { [Op.like]: workKey + ':%' }, status: 0 },
  attributes: ['id', 'groupKey', 'kind', 'seasonNumber'],
  raw: true
})
console.log('[1] memberItems:', memberItems.length)
// 2. listEdgesByItemIds
let edges: any[] = []
try {
  edges = await shareItemService.listEdgesByItemIds(memberItems.map((it: any) => String(it.id)))
  console.log('[2] listEdgesByItemIds 返回:', edges.length, '· status=0 过滤后:', edges.filter((e: any) => Number(e.status) === 0).length)
} catch (e: any) {
  console.log('[2] listEdgesByItemIds 调用失败:', e.message)
}
const shareIds = [...new Set(edges.map((e: any) => String(e.shareId)))]
console.log('[3] shareIds 去重:', shareIds.length)
// 3. findWorkMemberRows
try {
  const { ShareRepository } = await imp('src/repository/ShareRepository.ts')
  const repo = new ShareRepository()
  const rows = await repo.findWorkMemberRows(shareIds as string[])
  console.log('[4] findWorkMemberRows(shareIds) 返回:', rows.length)
  const rows2 = await repo.findWorkMemberRows((shareIds as string[]).slice(0, 10))
  console.log('[5] findWorkMemberRows(前10个) 返回:', rows2.length, '← 应为 ≤10')
} catch (e: any) {
  console.log('[4] findWorkMemberRows 调用失败:', e.message)
}
process.exit(0)
