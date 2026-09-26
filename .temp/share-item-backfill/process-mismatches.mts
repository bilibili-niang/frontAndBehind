/** 55 条错配清单处置：反向搜索验证三分类——valid(译名假阳性不动) / corrected(改 id+元数据) / demoted(降 notFound)
 *  用法：... process-mismatches.mts [--apply]（缺省 dry 只出报告）
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')
import * as fs from 'node:fs'

const APPLY = process.argv.includes('--apply')

function dice(a: string, b: string): number {
  const s1 = String(a ?? '').toLowerCase().replace(/[\s:：,，.。·\-—'"]+/g, '')
  const s2 = String(b ?? '').toLowerCase().replace(/[\s:：,，.。·\-—'"]+/g, '')
  if (!s1 || !s2) return 0
  if (s1 === s2) return 1
  if (s1.includes(s2) || s2.includes(s1)) return 0.9
  const G = (t: string) => { const m = new Map<string, number>(); for (let k = 0; k < t.length - 1; k++) { const x = t.slice(k, k + 2); m.set(x, (m.get(x) || 0) + 1) } return m }
  const ga = G(s1), gb = G(s2)
  if (!ga.size || !gb.size) return 0
  let hit = 0
  for (const [t, n] of ga) hit += Math.min(n, gb.get(t) || 0)
  return (2 * hit) / ([...ga.values()].reduce((x, y) => x + y, 0) + [...gb.values()].reduce((x, y) => x + y, 0))
}

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const list = JSON.parse(fs.readFileSync('../../../.temp/share-item-backfill/tmdb-full-audit-result.json', 'utf-8')).mismatches as any[]
  console.log(`待处置 ${list.length} 条${APPLY ? '（--apply 实际写库）' : '（dry 只出报告）'}`)

  const stats = { valid: 0, corrected: 0, demoted: 0, skipped: 0 }
  const detailLog: any[] = []

  for (const m of list) {
    const item = (await ShareItem.findByPk(m.id)) as any
    if (!item) { stats.skipped++; continue }
    const type = item.kind === 'tv' ? 'tv' : 'multi'
    // 反向搜索：用库存标题（zh-CN），看库存 id 是否在结果里
    let search: any
    try {
      search = await tmdbMetaService.tmdbGet(`/3/search/${type}`, { query: item.title, language: 'zh-CN' })
    } catch { stats.skipped++; continue }
    const results: any[] = search.results || []
    const storedInResults = results.some((r) => String(r.id) === String(item.externalId))

    if (storedInResults) {
      // 译名假阳性：库存 id 搜索可达，绑定有效
      stats.valid++
      detailLog.push({ ...m, action: 'valid' })
      continue
    }
    // 库存 id 搜不到 → 找最高相似候选
    let best: any = null
    let bestScore = 0
    for (const r of results.slice(0, 5)) {
      const d = dice(item.title, r.name || r.title || '')
      if (d > bestScore) { bestScore = d; best = r }
    }
    if (best && bestScore >= 0.5) {
      // 真错配且正确条目可寻 → 改 id + 刷新元数据
      stats.corrected++
      detailLog.push({ ...m, action: 'corrected', newId: best.id, newName: (best.name || best.title || '').slice(0, 30) })
      if (APPLY) {
        const detail = await tmdbMetaService.tmdbGet(`/3/${item.kind === 'tv' ? 'tv' : 'movie'}/${best.id}`, { language: 'zh-CN' }).catch(() => null)
        await item.update({
          externalId: String(best.id),
          matchStatus: 'matched',
          matchConfidence: 0.9,
          ...(detail ? {
            title: String(detail.name || detail.title || item.title).slice(0, 200),
            originalTitle: String(detail.original_name || detail.original_title || '').slice(0, 200) || null,
            posterPath: detail.poster_path ?? null,
            overview: detail.overview || null,
            voteAverage: detail.vote_average ?? null,
            year: detail.first_air_date || detail.release_date ? Number(String(detail.first_air_date || detail.release_date || '').slice(0, 4)) : null
          } : {})
        })
      }
    } else {
      // 找不到正确条目 → 降级 notFound（e: 卡转 t: 卡，待人工匹配）。
      // ⚠️ demote 需显式 --apply-demote：搜索不可达 ≠ 绑定错误（OVERLORD 第 N 季
      // 例：tmdb 64196 zh 名「不死者之王」，搜「OVERLORD 第 1 季」不可达但绑定正确，0925 实测）
      const DEMOTE = process.argv.includes('--apply-demote')
      stats.demoted++
      detailLog.push({ ...m, action: DEMOTE && APPLY ? 'demoted' : 'demoted-skipped' })
      if (DEMOTE && APPLY) {
        await item.update({ externalSource: 'none', externalId: '', matchStatus: 'notFound', matchConfidence: null })
      }
    }
  }

  console.log(`处置结果：valid(译名假阳性保留) ${stats.valid} / corrected(改 id) ${stats.corrected} / demoted(降级待人工) ${stats.demoted} / skipped ${stats.skipped}`)
  const out = '../../../.temp/share-item-backfill/mismatch-process-result.json'
  fs.writeFileSync(out, JSON.stringify({ stats, detail: detailLog }, null, 1))
  console.log('明细已写', out)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
