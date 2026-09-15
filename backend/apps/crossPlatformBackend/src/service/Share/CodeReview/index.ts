/**
 * 代码审查服务 - 纯规则审查引擎（无 LLM / 无网络 / 结果可复现）
 *
 * 来源：.docs/09-15/AI审查代码化与多作品展示需求.md
 * 对标 AiReviewService 的 LLM 四项审查（分类/匹配/违法/works 清单），输出同契约 JSON：
 *   { category, kind, match, legal, works[], 各项 confidence/evidence, engine:'code', rules[] }
 * 状态机与阈值复用 AiReviewService.mapStatus（违法 0.85 / unbound 0.85 / 分类 0.8）。
 *
 * works 语义（用户拍板 2026-09-15）：works 是资源内容清单——一个网盘资源下可含
 * 多部作品（多部电影/多个软件）或多季多集（S01~S05 各一项），是展示聚合的一等数据源；
 * tmdbMeta 是主作品绑定（展示富化/去重/匹配基线），审查永不写它。
 */
import type { FileTreeNode } from '@/schema/share/Share'
import { cleanName, dice, segments } from '@/service/PanCrawl/search/titleMatcher'
import { analyzeTree, extractWorks, humanSize, type RawWork } from './works'
import { judgeLegal, collectTreeNames } from './legal'
import { judgeCategory } from './category'

export interface CodeReviewInput {
  /** 分享标题 */
  title: string
  /** 网盘平台 */
  platform: string
  /** tmdbMeta 摘要（match 校验基线；无绑定为 null） */
  tmdbMeta: { title: string; originalTitle: string | null; mediaType: string; year: number | null } | null
  /** 文件树根节点（无树传 null） */
  tree: FileTreeNode | null
  /** 分类枚举（shareCategory 实查动态注入） */
  categories: Array<{ slug: string; name: string }>
}

export interface CodeReviewResult extends Record<string, unknown> {
  engine: 'code'
  category: string
  kind: string
  categoryConfidence: number
  categoryEvidence: string[]
  match: 'match' | 'mismatch' | 'uncertain' | 'not_applicable'
  matchConfidence: number
  matchEvidence: string[]
  suggestedTitle: string | null
  legal: 'legal' | 'illegal' | 'suspicious'
  legalConfidence: number
  legalCategory: string | null
  legalEvidence: string[]
  works: Array<Record<string, unknown>>
  worksCount: number
  keywords: { actors: string[]; tags: string[] }
  rules: string[]
}

/** 汉字字符重叠率（译名变体桥接：布里奇顿/布里杰顿家族、潘神/潘神的迷宫） */
function hanOverlap(a: string, b: string): number {
  const han = (s: string) => new Set((s.match(/\p{Script=Han}/gu) ?? []))
  const A = han(a)
  const B = han(b)
  if (A.size === 0 || B.size === 0) return 0
  let inter = 0
  for (const ch of A) if (B.has(ch)) inter++
  return inter / Math.min(A.size, B.size)
}

/** works 名 × tmdbMeta 名 归一化比对（与爬取管线 titleMatcher 同一套清洗/相似度） */
function checkMatch(
  works: RawWork[],
  tmdbMeta: CodeReviewInput['tmdbMeta'],
  treeEntryCount: number,
  lowSignalTree: boolean
): { match: CodeReviewResult['match']; matchConfidence: number; matchEvidence: string[]; suggestedTitle: string | null; rules: string[] } {
  if (!tmdbMeta || !tmdbMeta.title) {
    return { match: 'not_applicable', matchConfidence: 0, matchEvidence: [], suggestedTitle: null, rules: ['match:no-meta'] }
  }
  const metaNames = [tmdbMeta.title, tmdbMeta.originalTitle].filter((t): t is string => !!t && t.trim().length > 0).map((t) => cleanName(t))
  if (metaNames.length === 0) {
    return { match: 'not_applicable', matchConfidence: 0, matchEvidence: [], suggestedTitle: null, rules: ['match:meta-blank'] }
  }

  let bestSim = 0
  let bestWork: RawWork | null = null
  let exact = false
  for (const w of works) {
    const cleaned = cleanName(w.title)
    // 全串 + 分段（首段/最长汉字段）都参与比对：垃圾尾缀（压制组/规格词）不再拖累整体相似度
    const cands = [...new Set([cleaned, ...segments(cleaned)])].filter((s) => s.length >= 2)
    for (const cand of cands) {
      for (const metaName of metaNames) {
        if (cand === metaName) exact = true
        let sim = cand === metaName ? 1 : dice(cand, metaName)
        // 译名变体桥接：dice 打不到但汉字高度重叠（≥0.6 且 ≥2 字）→ 视作相似
        if (sim < 0.75) {
          const ov = hanOverlap(cand, metaName)
          if (ov >= 0.6 && (cand.match(/\p{Script=Han}/gu)?.length ?? 0) >= 2) sim = Math.max(sim, 0.78)
        }
        if (sim > bestSim) {
          bestSim = sim
          bestWork = w
        }
      }
    }
  }

  // 标题精确同名 → match（文件名本身即强证据，小树/单压缩包也成立，与 AI 语义一致）
  if (exact) {
    return {
      match: 'match',
      matchConfidence: 0.95,
      matchEvidence: [`作品「${bestWork!.title}」与绑定《${tmdbMeta.title}》一致`],
      suggestedTitle: null,
      rules: ['match:title-equal']
    }
  }
  // 树过小且无精确信号 → uncertain（信息不足，与 AI 的 uncertain 语义一致）
  if (treeEntryCount < 3 && works.length <= 1) {
    return { match: 'uncertain', matchConfidence: 0.3, matchEvidence: ['文件树过小，无信息可判'], suggestedTitle: null, rules: ['match:tiny-tree'] }
  }
  // 根名纯数字/无文字信号（如网盘分享 id 命名）→ 无法从内容佐证，交 uncertain 不硬判 mismatch
  if (lowSignalTree && bestSim < 0.75) {
    return { match: 'uncertain', matchConfidence: 0.3, matchEvidence: ['文件名无文字信号，无法佐证匹配'], suggestedTitle: null, rules: ['match:low-signal'] }
  }
  if (bestSim >= 0.75) {
    return {
      match: 'match',
      matchConfidence: Math.min(0.9, 0.6 + bestSim * 0.3),
      matchEvidence: [`作品「${bestWork!.title}」与《${tmdbMeta.title}》相似度 ${bestSim.toFixed(2)}`],
      suggestedTitle: null,
      rules: ['match:title-dice']
    }
  }
  if (bestSim >= 0.5) {
    return { match: 'uncertain', matchConfidence: 0.5, matchEvidence: [`最高相似度 ${bestSim.toFixed(2)}（阈值 0.75），存疑`], suggestedTitle: null, rules: ['match:gray-zone'] }
  }
  return {
    match: 'mismatch',
    matchConfidence: Math.min(0.9, 0.62 + (0.75 - bestSim)),
    matchEvidence: works.length > 0 ? [`清单中无《${tmdbMeta.title}》相关作品（实际为「${works[0].title}」等 ${works.length} 项）`] : ['文件树无可识别作品'],
    suggestedTitle: works[0]?.title ?? null,
    rules: ['match:no-overlap']
  }
}

class CodeReviewService {
  /**
   * 执行一次代码审查（纯函数式，不写库）。
   * 无树返回 null——调用方沿用 AiReviewService 的 no_tree 分支语义。
   */
  review(input: CodeReviewInput): CodeReviewResult | null {
    const { tree } = input
    if (!tree) return null

    const stats = analyzeTree(tree)
    const rawWorks = extractWorks(tree, input.title)

    // works 序列化为 AI 契约同构字段（富化由 AiReviewService.enrichWorks 在写入前统一做）
    const works = rawWorks.map((w) => ({
      title: w.title,
      kind: w.kind,
      seasonNumber: w.seasonNumber,
      seasons: w.seasons,
      episodes: w.episodes,
      evidence: w.evidence,
      sizeHint: w.sizeHint
    }))

    const legal = judgeLegal({ title: input.title, treeNames: collectTreeNames(tree) })
    // 低信号树：全部名称（含子目录/文件）均无文字（纯数字网盘 id 命名），作品与匹配均不可识别
    const treeNames = collectTreeNames(tree, 200)
    const lowSignalTree = !treeNames.some((n) => /[\p{Script=Han}A-Za-z]/u.test(n.name))
    const match = checkMatch(works, input.tmdbMeta, stats.fileCount + stats.dirCount, lowSignalTree)

    // works 主形态：tv 优先（带季即 tv），其余取首个非 other
    const dominantWorkKind = works.some((w) => w.kind === 'tv') ? 'tv' : works.find((w) => w.kind !== 'other')?.kind ?? null
    const category = judgeCategory({
      stats,
      title: input.title,
      rootName: String(tree.name ?? ''),
      dominantWorkKind,
      categories: input.categories
    })

    const rules = [
      `tree:${stats.fileCount}f/${stats.dirCount}d`,
      `works:${works.length}`,
      ...category.rules,
      ...match.rules,
      ...legal.rules
    ]

    return {
      engine: 'code',
      category: category.category,
      kind: category.kind,
      categoryConfidence: category.categoryConfidence,
      categoryEvidence: category.categoryEvidence,
      match: match.match,
      matchConfidence: match.matchConfidence,
      matchEvidence: match.matchEvidence,
      suggestedTitle: match.suggestedTitle,
      legal: legal.legal,
      legalConfidence: legal.legalConfidence,
      legalCategory: legal.legalCategory,
      legalEvidence: legal.legalEvidence,
      works,
      worksCount: works.length,
      keywords: { actors: [], tags: [] },
      rules
    }
  }
}

export const codeReviewService = new CodeReviewService()

// 供测试与富化复用的类型/工具再导出
export type { RawWork } from './works'
export { analyzeTree, extractWorks, humanSize } from './works'
export { parseCnNumber, matchSeasonMarker, stripNoise } from './works'
export { judgeLegal } from './legal'
export { judgeCategory } from './category'
