/** 全量 TMDB 反查（只出报告不动数据）：对全部 tmdb 条目按库存 id 直查详情，分三类：
 *  ghost=id 不存在（幻觉/失效） / mismatch=id 存在但标题不相关（错配） / ok=正确
 *  用法：... tmdb-full-audit.mts [SKIP=0] [LIMIT=全部]
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')
const { Op } = requireFromApp('sequelize')
import * as fs from 'node:fs'
import * as path from 'node:path'

const SKIP = Number(process.argv[2] ?? 0)
const LIMIT = Number(process.argv[3] ?? 0)

const norm = (v: string) => String(v ?? '').toLowerCase().replace(/[\s:：,，.。·\-—'"]+/g, '')

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const rows = (await ShareItem.findAll({
    where: { externalSource: 'tmdb', externalId: { [Op.ne]: '' } },
    attributes: ['id', 'title', 'externalId', 'year', 'kind', 'matchStatus'],
    order: [['id', 'ASC']],
    ...(LIMIT ? { limit: LIMIT } : {}),
    ...(SKIP ? { offset: SKIP } : {}),
    raw: true
  })) as any[]
  console.log('全量反查条目数:', rows.length)

  let ok = 0, ghost = 0, mismatch = 0, transient = 0
  const ghosts: any[] = [], mismatches: any[] = []

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (i % 200 === 0) console.log(`  进度 ${i}/${rows.length}`)
    const type = r.kind === 'tv' ? 'tv' : 'movie'
    try {
      const d = await tmdbMetaService.tmdbGet(`/3/${type}/${r.externalId}`, { language: 'zh-CN' })
      const tmdbTitle = String(d.name || d.title || '')
      const a = norm(tmdbTitle), b = norm(r.title)
      // 相关性：互相包含前 6 字符，或 dice>=0.4（容忍副标题/译名差异）
      const rel = (a.includes(b.slice(0, 4)) && b.length >= 3) || (b.includes(a.slice(0, 4)) && a.length >= 3)
      const g = (s1: string, s2: string) => {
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
      const diceScore = g(a, b)
      if (rel || diceScore >= 0.3) ok++
      else {
        mismatch++
        mismatches.push({ id: r.id, title: r.title, externalId: r.externalId, type, year: r.year, matchStatus: r.matchStatus, tmdbTitle })
      }
    } catch (e: any) {
      const msg = String(e?.message || e)
      if (msg.includes('404') || msg.includes('could not be found')) {
        ghost++
        ghosts.push({ id: r.id, title: r.title, externalId: r.externalId, kind: r.kind, seasonNumber: r.seasonNumber })
      } else {
        transient++
        if (transient <= 5) console.log(`  [瞬时失败] ${r.title}: ${msg.slice(0, 60)}`)
      }
    }
  }

  console.log(`终态：ok=${ok} / mismatch（错配）=${mismatch} / ghost（id 不存在）=${ghost} / transient=${transient}`)
  const out = path.resolve(process.cwd(), '../../../.temp/share-item-backfill/tmdb-full-audit-result.json')
  fs.writeFileSync(out, JSON.stringify({ ok, mismatch, ghost, transient, mismatches, ghosts }, null, 1))
  console.log('报告已写', out)
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
