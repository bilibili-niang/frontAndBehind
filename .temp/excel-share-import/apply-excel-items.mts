/**
 * excel 导入资源 · AI 识别条目挂边脚本
 *
 * 输入：identified/titles.json（i→title 索引）+ identified/batch-XX.json（ZCode agent 识别产物：
 *   [{ i, ct(规整标题), k(movie|tv|other), conf(0~1) }]）
 * 行为：对 share 表 source='excel' 的每条资源，按 title 查识别结果 →
 *   share_item resolve-or-create（groupKey 与后端读路径同源 itemGroupKey，seasonNumber=0，
 *   matchStatus='pending' 不刮削——TMDB 富化留给既有 tmdbIngest/手动匹配任务）→
 *   share_item_map resolve-or-create（uk itemId+shareId，evidence.paths 记 excel 来源标记，
 *   contentConfidence=识别置信度）。全程幂等，可重跑。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/excel-share-import/apply-excel-items.mts --dry
 *   ../../node_modules/.bin/tsx ../../../.temp/excel-share-import/apply-excel-items.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { itemGroupKey } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey.js')

const DRY = process.argv.includes('--dry')
const IDENT_DIR = path.resolve(process.cwd(), '../../../.temp/excel-share-import/identified')

interface IdentItem { i: number; ct: string; k: string; conf: number }

async function main() {
  const titles: Array<{ i: number; t: string }> = JSON.parse(fs.readFileSync(path.join(IDENT_DIR, 'titles.json'), 'utf8'))
  const titleToIdx = new Map<string, number>()
  for (const { i, t } of titles) titleToIdx.set(t, i)

  const ident = new Map<number, IdentItem>()
  for (let b = 1; b <= 13; b++) {
    const f = path.join(IDENT_DIR, `batch-${String(b).padStart(2, '0')}.json`)
    const arr: IdentItem[] = JSON.parse(fs.readFileSync(f, 'utf8'))
    for (const it of arr) ident.set(it.i, it)
  }
  console.log(`[load] titles=${titles.length} ident=${ident.size} dry=${DRY}`)

  const Share = db.models.Share as any
  const ShareItem = db.models.ShareItem as any
  const ShareItemMap = db.models.ShareItemMap as any

  const shares: Array<{ id: string; title: string; searchQuery: string | null }> = await Share.findAll({
    attributes: ['id', 'title', 'searchQuery'],
    where: { source: 'excel' },
    raw: true
  })
  console.log(`[shares] source=excel 共 ${shares.length} 条`)

  let itemsCreated = 0, itemsReused = 0, edgesCreated = 0, edgesReused = 0
  let skippedNoIdent = 0, skippedNoSheet = 0
  const dryItemKeys = new Set<string>()
  const dryEdgeKeys = new Set<string>()

  for (const share of shares) {
    const idx = titleToIdx.get(share.title)
    const identItem = idx !== undefined ? ident.get(idx) : undefined
    if (!identItem) { skippedNoIdent++; continue }
    // agent 产物兜底：个别行缺 ct 时回落原名（空格归一同 groupKey 口径）
    const identTitle = (identItem.ct ?? '').trim() || share.title
    const identKind = identItem.k || 'other'
    const meta = /#excel#(.+?)#r(\d+)/.exec(share.searchQuery ?? '')
    if (!meta) { skippedNoSheet++; continue }
    const sheet = meta[1]
    const row = Number(meta[2])

    const groupKey = itemGroupKey({ title: identTitle, kind: identKind, seasonNumber: 0 })
    let item: any = await ShareItem.findOne({ where: { groupKey } })
    if (item) {
      itemsReused++
    } else {
      if (DRY) { dryItemKeys.add(groupKey); item = { id: `dry-${groupKey}` } }
      else {
        item = await ShareItem.create({
          groupKey,
          title: identTitle, kind: identKind, seasonNumber: 0,
          externalSource: 'none', externalId: '', matchStatus: 'pending'
        })
        itemsCreated++
      }
    }

    const edgeKey = `${item.id}:${share.id}`
    const edge = DRY ? (dryEdgeKeys.has(edgeKey) ? { exist: true } : null) : (await ShareItemMap.findOne({ where: { itemId: item.id, shareId: share.id } }))
    if (edge) {
      edgesReused++
    } else {
      if (DRY) dryEdgeKeys.add(edgeKey)
      else {
        await ShareItemMap.create({
          itemId: item.id, shareId: share.id,
          evidence: { paths: [`excel:${sheet}#r${row}`] },
          contentConfidence: identItem.conf
        })
      }
      edgesCreated++
    }
  }

  console.log(`[done] items created=${itemsCreated} reused=${itemsReused} | edges created=${edgesCreated} reused=${edgesReused} | skip noIdent=${skippedNoIdent} noSheet=${skippedNoSheet}`)
  await db.close()
}

main().catch((e) => { console.error('[fatal]', e); process.exit(1) })
