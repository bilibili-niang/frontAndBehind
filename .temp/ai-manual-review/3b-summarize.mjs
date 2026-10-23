/**
 * 3b-summarize.mjs
 *
 * 读 pending-batch-{offset}.json，输出每条 id + title + 关键 fileTree / tmdbMeta 摘要
 * 到 stdout（不写文件），便于 AI 审查时直接看 summary，不必读 360KB JSON。
 *
 * 用法：
 *   cd backend && node ../.temp/ai-manual-review/3b-summarize.mjs 0
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const offset = Number(process.argv[2] ?? 0)
const p = path.join(HERE, `pending-batch-${String(offset).padStart(3, '0')}.json`)
const doc = JSON.parse(readFileSync(p, 'utf8'))

const rows = doc.rows ?? []

function safe(s) { return String(s ?? '').replace(/\s+/g, ' ').slice(0, 80) }
function shortTitle(t) { return safe(t) }

for (const r of rows) {
  const tree = r.fileTreeParsed ?? (typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree)
  const meta = r.tmdbMetaParsed ?? (typeof r.tmdbMeta === 'string' ? JSON.parse(r.tmdbMeta) : r.tmdbMeta)
  const treeRoot = tree?.tree
  const treeChildren = treeRoot?.children?.length ?? 0
  const treeFileCount = r.treeFileCount ?? tree?.fileCount ?? null
  const treeTotalSize = r.treeTotalSize ?? tree?.totalSize ?? null
  const metaTitle = meta?.title ?? null
  const metaYear = meta?.year ?? null
  const metaNotFound = meta?.notFound ?? null
  const metaMediaType = meta?.mediaType ?? null
  const metaSource = meta?.source ?? null

  console.log('═'.repeat(96))
  console.log(`id: ${r.id}`)
  console.log(`  title: ${shortTitle(r.title)}`)
  console.log(`  platform: ${r.platform}  sourceType: ${r.sourceType}  url: ${safe(r.url)}`)
  console.log(`  extractCode: ${r.extractCode ?? '(无)'}  metaMatchStatus: ${r.metaMatchStatus}  manualMatch: ${r.manualMatch}`)
  console.log(`  hasTree: ${r.hasTree}  treeFileCount: ${treeFileCount}  treeTotalSize: ${treeTotalSize}  treeRootChildren: ${treeChildren}`)
  console.log(`  tmdbMeta: ${meta ? JSON.stringify({ title: metaTitle, year: metaYear, mediaType: metaMediaType, source: metaSource, notFound: metaNotFound }) : '(空)'}`)
  console.log(`  linkStatus: ${r.linkStatus}  linkCheckedAt: ${r.linkCheckedAt ?? '(未检)'}  createdAt: ${r.createdAt}`)

  // fileTree 顶层 + 二级叶子摘要（按 DFS，max 30 行）
  if (tree && treeRoot) {
    console.log('  fileTree 顶层（前 30 行）:')
    const lines = []
    const walk = (n, prefix) => {
      if (lines.length >= 30) return
      const label = (n.type === 'dir' ? n.name + '/' : n.name)
      lines.push(prefix + label)
      if (n.children && n.type === 'dir') {
        for (const c of n.children.slice(0, 30 - lines.length)) walk(c, prefix + '  ')
      }
    }
    walk(treeRoot, '')
    if (lines.length === 30) lines.push('  ...(树过大截断)')
    for (const l of lines) console.log('    ' + l)
  } else {
    console.log('  fileTree: (空)')
  }
}
console.log('═'.repeat(96))
console.log(`共 ${rows.length} 条`)