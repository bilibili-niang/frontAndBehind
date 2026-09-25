/**
 * item 数据清理：t: 键标题变体去重（0924 自测发现「绝命毒师 第4季」重复卡）
 *
 * 背景：resolveItem 的 e:→t: 收编按「同规整标题」匹配——磁力识别等来源的标题带季尾缀
 * （绝命毒师 第4季 ≠ 绝命毒师），收编匹配不到，留下重复条目卡。
 *
 * 规则（保守）：t: 键条目（无外部 ID），标题剥掉季尾缀（第N季/第N部/Season N/SN）后，
 * 与某个 e: 键条目的规整标题相同且 kind/seasonNumber 一致 → 唯一命中才收编：
 * 边过继（uk 冲突合并 evidence）→ 元数据 null 补齐 → 硬删 t: 行。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/dedupe-title-variants.mts --dry
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/dedupe-title-variants.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })

const DRY = process.argv.includes('--dry')
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { normalizeItemTitle, itemGroupKey } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey.js')

/** 标题变体归一：剥季尾缀 + 规整小写 */
const stripSeasonSuffix = (title: string) =>
  normalizeItemTitle(title)
    .replace(/第\s*\d+\s*季\s*$/i, '')
    .replace(/第\s*\d+\s*部\s*$/i, '')
    .replace(/season\s*\d+\s*$/i, '')
    .replace(/\s*s\d{1,2}\s*$/i, '')
    .replace(/\s+$/, '')
    .toLowerCase()

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const ShareItemMap = (db as any).models.ShareItemMap
  const all = (await ShareItem.findAll({ raw: true })) as any[]
  const eItems = all.filter((r) => r.groupKey?.startsWith('e:'))
  const tItems = all.filter((r) => r.groupKey?.startsWith('t:'))

  let adopted = 0
  let skippedMulti = 0
  let skippedNoTarget = 0
  for (const t of tItems) {
    const base = stripSeasonSuffix(t.title)
    if (!base) { skippedNoTarget++; continue }
    const candidates = eItems.filter(
      (e) =>
        e.kind === t.kind &&
        Number(e.seasonNumber) === Number(t.seasonNumber) &&
        stripSeasonSuffix(e.title) === base
    )
    if (candidates.length === 0) { skippedNoTarget++; continue }
    if (candidates.length > 1) { skippedMulti++; console.log(`  [跳过-多候选] ${t.title} → ${candidates.map((c) => c.groupKey).join(', ')}`); continue }

    const target = candidates[0]
    const edges = (await ShareItemMap.findAll({ where: { itemId: t.id } })) as any[]
    for (const edge of edges) {
      const [newEdge, created] = await ShareItemMap.findOrCreate({
        where: { itemId: target.id, shareId: edge.shareId },
        defaults: { itemId: target.id, shareId: edge.shareId, evidence: edge.evidence, contentConfidence: edge.contentConfidence, status: edge.status }
      })
      if (!created) {
        // uk 冲突：evidence 并进新边后删旧边
        const merged = {
          paths: [...((newEdge.evidence?.paths) ?? []), ...((edge.evidence?.paths) ?? [])].filter((v: string, i: number, a: string[]) => a.indexOf(v) === i),
          ...(edge.evidence?.sizeHint || newEdge.evidence?.sizeHint ? { sizeHint: edge.evidence?.sizeHint ?? newEdge.evidence?.sizeHint } : {})
        }
        await newEdge.update({ evidence: merged })
        await edge.destroy()
      } else if (!DRY) {
        await edge.destroy()
      }
    }
    // 元数据 null 补齐（t 行可能有海报/简介）
    const patch: Record<string, unknown> = {}
    for (const k of ['posterPath', 'overview', 'year', 'voteAverage', 'genres', 'originalTitle'] as const) {
      if (t[k] != null && t[k] !== '' && (target[k] == null || target[k] === '')) patch[k] = t[k]
    }
    if (Object.keys(patch).length && !DRY) await ShareItem.update(patch, { where: { id: target.id } })
    if (!DRY) await ShareItem.destroy({ where: { id: t.id } })
    adopted++
    console.log(`  [收编] t:${t.title}(S${t.seasonNumber}, ${String(t.id).slice(0, 8)}) → ${target.groupKey} 边${edges.length} 条${DRY ? '（dry 未执行）' : ''}`)
  }
  console.log(`结果：t: 条目 ${tItems.length}，收编 ${adopted}，无目标 ${skippedNoTarget}，多候选跳过 ${skippedMulti}${DRY ? '（dry 全程未写库）' : ''}`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
