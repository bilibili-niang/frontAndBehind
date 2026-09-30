/**
 * wps 链接导入 · AI 识别条目挂边脚本（0928 excel-share-import/apply-excel-items.mts 同构，适配本轮目录）
 *
 * 输入：identified/titles.json（{i,t} 索引）+ identified/batch-01..07.json（子 agent 识别产物
 *   [{i, ct(规整标题), k(movie|tv|other), conf}]）
 * 行为：share 表本轮 wps 导入行（source='excel' 且当日创建），按 title 查识别结果 →
 *   share_item resolve-or-create（groupKey=itemGroupKey，seasonNumber=0，matchStatus='pending'，
 *   TMDB 富化留给 tmdbIngest/手动匹配）→ share_item_map resolve-or-create（evidence.paths
 *   记 excel:资源清单#rN 行标记，contentConfidence=识别置信度）。全程幂等可重跑。
 *
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/wps-links-import/apply-wps-items.mts [--dry]
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(dir, '../../backend/apps/crossPlatformBackend')
const req = createRequire(path.resolve(appDir, 'package.json'))
req('dotenv').config({ path: path.resolve(appDir, '.env.development') })

const { default: db } = await import(pathToFileURL(path.resolve(appDir, 'src/config/db.ts')).href)
const { itemGroupKey } = await import(pathToFileURL(path.resolve(appDir, 'src/service/Share/shared/itemGroupKey.ts')).href)

const DRY = process.argv.includes('--dry')
const IDENT_DIR = path.resolve(dir, 'identified')
const BATCHES = 7

interface IdentItem { i: number; ct: string; k: string; conf: number }

async function main() {
  const titles: Array<{ i: number; t: string }> = JSON.parse(fs.readFileSync(path.join(IDENT_DIR, 'titles.json'), 'utf8'))
  const titleToIdx = new Map<string, number>()
  for (const { i, t } of titles) titleToIdx.set(t, i)

  const ident = new Map<number, IdentItem>()
  for (let b = 1; b <= BATCHES; b++) {
    const f = path.join(IDENT_DIR, `batch-${String(b).padStart(2, '0')}.json`)
    const arr: IdentItem[] = JSON.parse(fs.readFileSync(f, 'utf8'))
    for (const it of arr) ident.set(it.i, it)
  }
  console.log(`[load] titles=${titles.length} ident=${ident.size} dry=${DRY}`)

  const Share = db.models.Share as any
  const ShareItem = db.models.ShareItem as any
  const ShareItemMap = db.models.ShareItemMap as any

  const { Op } = req('sequelize')
  const shares: Array<{ id: string; title: string; searchQuery: string | null }> = await Share.findAll({
    attributes: ['id', 'title', 'searchQuery'],
    where: {
      source: 'excel',
      createdAt: { [Op.gte]: new Date(Date.now() - 24 * 3600_000) },
    },
    raw: true
  })
  console.log(`[shares] 本轮 wps 导入行 共 ${shares.length} 条`)

  let itemsCreated = 0, itemsReused = 0, edgesCreated = 0, edgesReused = 0
  let skippedNoIdent = 0, skippedNoSheet = 0
  for (const share of shares) {
    const idx = titleToIdx.get(share.title)
    const identItem = idx !== undefined ? ident.get(idx) : undefined
    if (!identItem) { skippedNoIdent++; continue }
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
      if (DRY) { item = { id: `dry-${groupKey}` } }
      else {
        item = await ShareItem.create({
          groupKey,
          title: identTitle, kind: identKind, seasonNumber: 0,
          externalSource: 'none', externalId: '', matchStatus: 'pending'
        })
        itemsCreated++
      }
    }

    const edge = DRY ? null : (await ShareItemMap.findOne({ where: { itemId: item.id, shareId: share.id } }))
    if (edge) {
      edgesReused++
    } else {
      if (!DRY) {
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
  await (db as any).close?.()
}

main().catch((e) => { console.error('[fatal]', e); process.exit(1) })
