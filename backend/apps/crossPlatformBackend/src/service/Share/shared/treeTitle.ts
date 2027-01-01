/**
 * 从文件树反推作品名（2027-01-02）
 *
 * 背景：网盘频道每天发「2027年1月1日」这类日期包，包内其实常常是**一部**短剧或电影
 * （实测 `2027年1月1日` 的树内是《七零漂亮小媳妇不追了 第三季》117 集，`2027短剧/1/…`）。
 * 这类条目名不是作品名，LLM 匹配入口一律按占位名跳过，于是真片子永远进不了作品库。
 *
 * 口径（宁可返回 null 不可猜错）：
 *   - 只认「所有视频文件共享的最深目录」——多作品合集共享层浅，自然返回 null（不建错边）；
 *   - 跳过纯数字/纯符号目录名（`1`、`15`）与通用包名（`2027短剧`、`电影`、`更新合集`）；
 *   - 视频只有一个且没有可用目录名时，退回该视频文件名；
 *   - 任何一步不确定就返回 null，由调用方继续按占位名跳过。
 *
 * 纯函数、零 IO，可直接单测。
 */

const VIDEO_EXT = /\.(?:mp4|mkv|avi|mov|wmv|flv|m2ts|ts|rmvb|webm|iso)$/i
/** 通用包名：不含具体作品信息，不能当片名 */
const GENERIC = /^(?:(?:19|20)\d{2}\s*)?(?:短剧|电影|电视剧|影视|剧集|合集|资源|更新|番剧)(?:更新|合集|包|目录|整理)?\d*$/
const HAS_LETTER = new RegExp('\\p{L}', 'u')
const DATE_ONLY = /^\s*(?:19|20)\d{2}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日?\s*$/

export interface TreeNodeLike {
  name?: unknown
  children?: TreeNodeLike[]
}

function nameOf(n: TreeNodeLike | null | undefined): string {
  return String(n?.name ?? '').trim()
}

function isDir(n: TreeNodeLike): boolean {
  return Array.isArray(n.children) && n.children.length > 0
}

/** 目录名是否可以作为作品名（排除数字/符号/日期/通用包名） */
export function isUsableWorkName(raw: string): boolean {
  const t = raw.trim()
  if (t.length < 2 || t.length > 80) return false
  if (!HAS_LETTER.test(t)) return false
  if (DATE_ONLY.test(t)) return false
  if (GENERIC.test(t)) return false
  return true
}

/** 去掉扩展名并按文件名清洗（只做最小处理，交给下游 LLM/清洗继续处理） */
function fileNameTitle(name: string): string {
  return name.replace(VIDEO_EXT, '').replace(/[_.]+/g, ' ').trim()
}

interface VideoRef {
  ancestors: string[]
  fileName: string
}

function collectVideos(node: TreeNodeLike, ancestors: string[], out: VideoRef[], budget = 20000): void {
  if (out.length >= budget) return
  const children = Array.isArray(node.children) ? node.children : []
  const name = nameOf(node)
  if (children.length === 0) {
    // 叶子：视频扩展名优先；无扩展名的一律不算（.jpg/.json/.txt 噪声太多）
    if (VIDEO_EXT.test(name)) out.push({ ancestors, fileName: name })
    return
  }
  const next = isDir(node) ? [...ancestors, name] : ancestors
  for (const c of children) collectVideos(c, next, out, budget)
}

/**
 * 列出树里各自独立的作品（按视频所属最深可用目录名归组）。
 * 供「日期包内含多部作品」这类诊断/拆包场景使用；单元素即唯一作品。
 */
export function listWorkCandidates(root: TreeNodeLike | null | undefined): Array<{ title: string; videoCount: number }> {
  if (!root) return []
  const videos: VideoRef[] = []
  for (const c of Array.isArray(root.children) ? root.children : []) collectVideos(c, [], videos)
  if (videos.length === 0) return []
  const groups = new Map<string, number>()
  for (const v of videos) {
    let title: string | null = null
    for (let i = v.ancestors.length - 1; i >= 0; i--) {
      if (isUsableWorkName(v.ancestors[i])) { title = v.ancestors[i]; break }
    }
    if (!title) title = fileNameTitle(v.fileName)
    if (!isUsableWorkName(title)) continue
    groups.set(title, (groups.get(title) ?? 0) + 1)
  }
  return [...groups.entries()]
    .map(([title, videoCount]) => ({ title, videoCount }))
    .sort((a, b) => b.videoCount - a.videoCount)
}

/**
 * 从文件树反推作品名。返回 null 表示「这棵树不能安全地推出单一作品名」。
 * @param root 树根节点（share.fileTree.tree）
 */
export function deriveWorkTitleFromTree(root: TreeNodeLike | null | undefined): string | null {
  const groups = listWorkCandidates(root)
  if (groups.length === 0) return null
  // 只有一组：唯一作品，直接用
  if (groups.length === 1) return groups[0].title
  // 多组：仅当头部一组占比 ≥90% 且集数可观时才认为是「主作品 + 零星样片」（如根目录挂了个 sample.mp4）
  const total = groups.reduce((n, g) => n + g.videoCount, 0)
  const top = groups[0]
  if (top.videoCount >= 5 && top.videoCount / total >= 0.9) return top.title
  return null
}
