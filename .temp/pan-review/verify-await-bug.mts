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
await imp('src/config/db.ts')
const { createRequire } = await import('node:module')
const req2 = createRequire(path.join(appDir, 'package.json'))
const { Op } = req2('sequelize')
const repoMod: any = await imp('src/repository/ShareRepository.ts')
const ShareRepository = repoMod.ShareRepository ?? repoMod.default
console.log('ShareRepository 类型:', typeof ShareRepository)
const repo = new ShareRepository()
// 取 1184 个 id（复用前面的链路）
const shareItemMod: any = await imp('src/schema/share/ShareItem.ts')
const ShareItem = shareItemMod.ShareItem ?? shareItemMod.default
const items = await ShareItem.findAll({ where: { groupKey: { [Op.like]: 'e:tmdb:940721:%' }, status: 0 }, attributes: ['id'], raw: true })
console.log('memberItems:', items.length)
const sMod: any = await imp('src/service/Share/ItemService/index.ts')
const sis = sMod.shareItemService ?? sMod.default
const edges = await sis.listEdgesByItemIds(items.map((x: any) => String(x.id)))
const shareIds = [...new Set(edges.map((e: any) => String(e.shareId)))]
console.log('shareIds:', shareIds.length)
console.log('--- 对照实验 ---')
const a = await repo.findWorkMemberRows(shareIds as string[])
console.log('[A] findWorkMemberRows(ids)  C端分支(疑缺await):', a.length, a.length > 2000 ? '← ★全表!' : '← 正常')
const b = await repo.findWorkMemberRows((shareIds as string[]).slice(0, 50), { publicScope: false })
console.log('[B] findWorkMemberRows(ids,{publicScope:false}) 管理端分支:', b.length, b.length <= 50 ? '← 正常' : '← 异常')
const cc = await repo.findWorkMemberRows((shareIds as string[]).slice(0, 50))
console.log('[C] findWorkMemberRows(前50) C端分支:', cc.length, cc.length <= 50 ? '← 正常' : '← ★全表!')
process.exit(0)
