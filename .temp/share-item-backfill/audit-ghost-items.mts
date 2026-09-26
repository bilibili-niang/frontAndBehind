/**
 * 幽灵/错绑条目全量审计（0925 用户指令：揪出根因，很多可能都是这样）
 *
 * 原理：条目标题 vs 资源树内路径（所有目录段+文件名）的最大 dice 相似度。
 * 低分 = 资源树里找不到任何与条目标题相关的内容 → 疑似旧富化错配/幽灵条目。
 *
 * 分组：
 * - 有证据边：路径真实存在（迁移时已校正），但标题与路径不相关 → 内容级错配（如 超人→古堡守灵人目录）
 * - 无证据边（主绑定镜像/自定义）：标题即资源标题，资源标题与树内容无关 → 标题党资源+错误富化
 *
 * 用法：... migrate 脚本同目录。--threshold 0.3 自定义阈值。--dry 仅输出报告不写库。
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const fs = requireFromApp('fs')
const path = requireFromApp('path')

const THRESHOLD = Number(process.argv[process.argv.indexOf('--threshold') + 1] ?? 0.3)

const norm = (v: string) => String(v ?? '').toLowerCase().replace(/[\s·．.，,：:～~\-—_()（）\[\]【】&＆@＠!！?？'"]+/g, '')

function dice(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.includes(b) || b.includes(a)) return 0.9
  const grams = (s: string) => {
    const g = new Map<string, number>()
    for (let i = 0; i < s.length - 1; i++) {
      const t = s.slice(i, i + 2)
      g.set(t, (g.get(t) || 0) + 1)
    }
    return g
  }
  const ga = grams(a), gb = grams(b)
  if (!ga.size || !gb.size) return 0
  let hit = 0
  for (const [t, n] of ga) hit += Math.min(n, gb.get(t) || 0)
  return (2 * hit) / ([...ga.values()].reduce((x, y) => x + y, 0) + [...gb.values()].reduce((x, y) => x + y, 0))
}

/** 标题 vs 树内全部路径（目录段+文件全路径）的最大相似度 */
function maxScoreAgainstTree(titleNorm: string, paths: string[]): { score: number; best: string } {
  let best = ''
  let score = 0
  for (const p of paths) {
    const lower = p.toLowerCase()
    const segments = lower.split('/')
    for (const seg of segments) {
      const s = dice(titleNorm, norm(seg))
      if (s > score) { score = s; best = p }
    }
    const full = dice(titleNorm, norm(lower))
    if (full > score) { score = full; best = p }
  }
  return { score, best }
}

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const ShareItemMap = (db as any).models.ShareItemMap
  const Share = (db as any).models.Share

  const items = (await ShareItem.findAll({ raw: true })) as any[]
  const itemById = new Map(items.map((i) => [String(i.id), i]))
  const edges = (await ShareItemMap.findAll({ raw: true })) as any[]

  // 按 shareId 分组，逐资源处理（fileTree 逐个拉，控内存）
  const edgesByShare = new Map<string, any[]>()
  for (const e of edges) {
    const arr = edgesByShare.get(String(e.shareId)) ?? []
    arr.push(e)
    edgesByShare.set(String(e.shareId), arr)
  }
  console.log(`边 ${edges.length} 条 / 资源 ${edgesByShare.size} 个，阈值 ${THRESHOLD}`)

  const report: any[] = []
  let done = 0
  const treeCache = new Map<string, { paths: string[] } | null>()

  for (const [shareId, shareEdges] of edgesByShare) {
    done++
    if (done % 200 === 0) console.log(`  进度 ${done}/${edgesByShare.size}`)
    let tree = treeCache.get(shareId) ?? null
    if (tree === null && !treeCache.has(shareId)) {
      const share = await Share.findByPk(shareId, { attributes: ['fileTree'] })
      const paths: string[] = []
      const walk = (node: any, prefix: string) => {
        for (const c of node?.children ?? []) {
          const p = prefix ? `${prefix}/${c.name}` : String(c.name)
          paths.push(p)
          if (c.type === 'dir') walk(c, p)
        }
      }
      try { walk((share?.get({ plain: true }).fileTree || {}).tree, '') } catch { /* ignore */ }
      tree = { paths }
      treeCache.set(shareId, tree)
      if (treeCache.size > 400) treeCache.clear() // 简单防膨胀（命中失效重拉，代价可接受）
    }

    for (const edge of shareEdges) {
      const item = itemById.get(String(edge.itemId))
      if (!item) continue
      const titleNorm = norm(item.title)
      if (!titleNorm) continue
      const { score, best } = maxScoreAgainstTree(titleNorm, tree!.paths)
      const evidencePaths: string[] = (edge.evidence?.paths ?? []) as string[]
      const hasEvidence = evidencePaths.length > 0
      // 有证据边：证据路径本身真实（迁移已校正），校验「标题 vs 证据路径」
      // 无证据边（主绑定镜像）：校验「标题 vs 全树路径」
      let s = score
      let bestPath = best
      if (hasEvidence) {
        s = 0
        for (const ep of evidencePaths) {
          const segs = ep.toLowerCase().split('/')
          for (const seg of segs) {
            const d = dice(titleNorm, norm(seg))
            if (d > s) { s = d; bestPath = ep }
          }
        }
      }
      if (s < THRESHOLD) {
        report.push({
          itemId: item.id, itemTitle: item.title, groupKey: item.groupKey,
          kind: item.kind, season: item.seasonNumber,
          external: `${item.externalSource}:${item.externalId}`,
          shareId: shareId.slice(0, 8), hasEvidence, evidencePaths,
          score: Number(s.toFixed(2)), bestPath: bestPath.slice(0, 100),
        })
      }
    }
  }

  report.sort((a, b) => a.score - b.score)
  const out = path.resolve(process.cwd(), '../../../.temp/share-item-backfill/ghost-audit-report.json')
  fs.writeFileSync(out, JSON.stringify({ threshold: THRESHOLD, total: report.length, report }, null, 1))
  console.log(`疑似幽灵/错绑边 ${report.length} 条 → ${out}`)
  console.log('前 15 条：')
  for (const r of report.slice(0, 15)) {
    console.log(`  [${r.score}] ${r.itemTitle} (${r.external}, ${r.kind} S${r.season}) | share=${r.shareId} | evidence=${r.hasEvidence}`)
  }
  await (db as any).close()
}
main().catch((e) => { console.error(e); process.exit(1) })
