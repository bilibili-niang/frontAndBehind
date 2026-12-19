/**
 * LLM 输入层：全树候选名频次摘要（E1，2026-12-04）
 *
 * 背景：`sampleTree` 只给 LLM 200 行采样文本，短剧文件树动辄上百集，
 * 完整剧名与防爬残缺串（`D斗🍍`）的频次对比被截断淹没。本模块基于全树
 * （复用 collectTreeNames 的 2000 条上限）产出结构性证据，让 LLM 交叉验证标题。
 *
 * 设计边界：
 *   - 只做统计，不改写标题——残缺串原样呈现，与分享标题形成对比由 LLM 判断
 *   - 去噪用 stripNoise + deinterfereTitle：剥画质/扩展名与汉字间插入字母，
 *     但保留开头孤立字母（D斗🍍）——它与 A计划 形式相同，须由 LLM 结合分享标题区分
 *   - 纯函数、零 IO，可直接单测
 */
import { collectTreeNames } from '@/service/Share/CodeReview/legal'
import { analyzeTree, deinterfereTitle, humanSize, stripNoise } from '@/service/Share/CodeReview/works'
import { detectTreeShapeSignals, formatTreeShapeSignals } from './treeShape'
import type { FileTreeNode } from '@/schema/share/Share'

const NAME_LIMIT = 2000
const TOP_N = 10

interface NameBucket {
  count: number
  dirs: number
  files: number
}

/**
 * 全树节点名频次摘要（注入 LLM user prompt 的 treeEvidenceText 字段）
 * @param root 文件树根
 * @param shareTitle 分享标题（仅用于标注参照，不改变输出频次）
 * @returns 摘要文本；无树时返回空串（调用方跳过注入）
 */
export function buildTreeEvidenceText(root: FileTreeNode | null, shareTitle = ''): string {
  // 无子节点时统计无意义（根节点自身不算证据），避免 prompt 注入噪声
  if (!root || !Array.isArray((root as any).children) || (root as any).children.length === 0) return ''

  const nodes = collectTreeNames(root as any, NAME_LIMIT)
  if (nodes.length <= 1) return ''

  // 1. 节点名频次（去噪后归并；目录/文件分别计数）
  const buckets = new Map<string, NameBucket>()
  for (const n of nodes) {
    const cleaned = deinterfereTitle(stripNoise(n.name)) || stripNoise(n.name)
    if (cleaned.length < 2) continue
    // 纯数字/纯集号无区分价值
    if (/^[\d\s]+$/.test(cleaned)) continue
    let b = buckets.get(cleaned)
    if (!b) {
      b = { count: 0, dirs: 0, files: 0 }
      buckets.set(cleaned, b)
    }
    b.count++
    if (n.type === 'dir') b.dirs++
    else b.files++
  }

  const top = [...buckets.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, TOP_N)

  // 2. 集数统计：从文件名提取集号，找最长连续段
  const episodes = new Set<number>()
  for (const n of nodes) {
    const name = String(n.name ?? '')
    const m = name.match(/(?:第\s*)?(\d{1,4})\s*集/i) || name.match(/(?:^|[\s._-])[Ee][Pp]?\s*(\d{1,4})(?:$|[\s._-])/i)
    if (m) {
      const num = Number(m[1])
      if (num > 0 && num < 10000) episodes.add(num)
    }
  }
  const sorted = [...episodes].sort((a, b) => a - b)
  let bestStart = 0
  let bestLen = 0
  let curStart = 0
  let curLen = 0
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] === sorted[i - 1] + 1) {
      curLen++
    } else {
      curStart = i
      curLen = 1
    }
    if (curLen > bestLen) {
      bestLen = curLen
      bestStart = curStart
    }
  }
  const episodeText =
    bestLen >= 2
      ? `集数统计：连续编号视频 ${bestLen} 个（第${String(sorted[bestStart]).padStart(3, '0')}-${String(sorted[bestStart + bestLen - 1]).padStart(3, '0')}集）`
      : sorted.length > 0
        ? `集数统计：检出 ${sorted.length} 个离散集号，无连续段`
        : '集数统计：未检出集号'

  // 3. 形态统计（复用 analyzeTree）；总大小单独遍历
  const stats = analyzeTree(root as any)
  let totalBytes = 0
  let sizeKnown = true
  const walkSize = (node: FileTreeNode) => {
    if (node.type === 'dir') {
      for (const c of node.children ?? []) walkSize(c)
      return
    }
    if (typeof node.size === 'number') totalBytes += node.size
    else sizeKnown = false
  }
  walkSize(root)
  const sizeText = sizeKnown && totalBytes > 0 ? `，总大小 ${humanSize(totalBytes)}` : ''
  const shapeText = `形态：视频 ${stats.video} / 其他 ${Math.max(0, stats.fileCount - stats.video)} / 目录 ${stats.dirCount}${sizeText}`

  // 4. 拼装（参照标题只在提示里出现一次，避免 prompt 膨胀）
  const lines: string[] = []
  lines.push(`全树节点名频次 Top${TOP_N}（去噪后，基于全树统计，不受上方采样截断影响）：`)
  for (const [name, b] of top) {
    lines.push(`  ${name}  ${b.count} 次（目录 ${b.dirs} / 文件 ${b.files}）`)
  }
  if (buckets.size > TOP_N) lines.push(`  ...（其余 ${buckets.size - TOP_N} 种名称未列出）`)
  lines.push(episodeText)
  lines.push(shapeText)
  lines.push(formatTreeShapeSignals(detectTreeShapeSignals(root)))
  if (shareTitle) lines.push(`参照分享标题：${shareTitle}（若高频节点名是其残缺投影，以完整形态为准）`)
  return lines.join('\n')
}

/**
 * 平台 / 语言 / 画质 / 版本标记：不是片名主体，抽取外语文片名时剔除。
 * 多为采集文件名里尾随的平台缩写、语言标记与版本尾缀（AMZN / CHS-HAN / 中英 等）。
 */
const FOREIGN_NOISE_WORDS = new Set(
  [
    'amzn', 'amc', 'apple', 'hulu', 'netflix', 'disney', 'hbo', 'prime', 'catchplay',
    'chs', 'cht', 'han', 'eng', 'hin', 'korean', 'korea', 'jap', 'jpn', 'hindi', 'tamil', 'telugu',
    'hd', 'uhd', '4k', '8k', '404', 'true', 'remux', 'webrip', 'webdl', 'web', 'dl', 'bl', 'ray',
    'bdrip', 'hdr', 'dolby', 'dts', 'aac', 'flac', 'ac3', 'atmos', 'hevc', 'x265', 'x264', 'h264', 'h265',
    '中英', '双语', '国英', '官中', '官译', '中字', '国语', '粤语', '简体', '繁体', '字幕'
  ].map(w => w.toLowerCase())
)

/**
 * 从文件树节点名抽取外语文（拉丁 / 谚文 / 假名）片名候选（2026-12-19）。
 *
 * 背景：LLM 还原出的 query 常退化成残留防爬首字母的脏中文译名，而文件树证据里
 * 已有完整英文原名（如 `Woodwalkers 2024 中英`、`Cold Wallet 2024 中英 404`）；
 * TMDB 是英文库，拿英文原名检索命中率远高于脏中文词。本函数把这些原名抽出来作为
 * 备选 query，交由多源编排依次尝试。
 *
 * 口径：
 *   - 复用 stripNoise / deinterfereTitle 去噪去干扰；
 *   - 剔除年份、纯数字、平台 / 语言 / 画质标记词；
 *   - 仅保留含 ≥3 字母拉丁词、谚文或假名的片段；纯中文 / 纯数字片段不作为备选；
 *   - 保序去重，最多 limit 个；纯函数、零 IO。
 */
export function extractForeignTitleCandidates(tree: FileTreeNode | null, limit = 5): string[] {
  if (!tree || !Array.isArray((tree as any).children) || (tree as any).children.length === 0) return []
  const nodes = collectTreeNames(tree as any, NAME_LIMIT)
  const seen = new Set<string>()
  const out: string[] = []
  for (const n of nodes) {
    const cleaned = deinterfereTitle(stripNoise(n.name)) || stripNoise(n.name)
    if (!cleaned) continue
    const parts = cleaned.split(/[\s._\-/]+/).filter(Boolean)
    const kept = parts.filter((p) => {
      const lower = p.toLowerCase()
      if (FOREIGN_NOISE_WORDS.has(lower)) return false
      if (/^(19|20)\d{2}$/.test(p)) return false // 年份
      if (/^\d+$/.test(p)) return false // 纯集号 / 数字
      return true
    })
    const joined = kept.join(' ').trim()
    if (!joined) continue
    // 码点区间判断：谚文音节 AC00–D7AF、假名 3040–30FF；用码点比较而非正则区间，
    // 避免宽区间误纳汉字，也规避正则字面量 unicode 转义在转译期被改写的歧义。
    const hasLatin = /[A-Za-z]{3,}/.test(joined)
    const cps = [...joined].map((ch) => ch.codePointAt(0)!)
    const hasKorean = cps.some((c) => c >= 0xAC00 && c <= 0xD7AF)
    const hasKana = cps.some((c) => c >= 0x3040 && c <= 0x30FF)
    if (!hasLatin && !hasKorean && !hasKana) continue
    const key = joined.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(joined)
    if (out.length >= limit) break
  }
  return out
}
