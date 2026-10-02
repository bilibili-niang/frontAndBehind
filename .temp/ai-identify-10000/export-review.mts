/**
 * 全量未审资源导出脚本（.temp/ai-identify-10000）
 *
 * 口径（用户拍板 2026-10-02）：deletedAt IS NULL AND aiReviewStatus IS NULL 的**全部**记录
 * （不分 status/linkStatus），有树走树批、无树走无树包，全部由 ZCode agent 逐条审查。
 *
 * 产物：
 *   batches/batch-XXX.json    有树资源，25 条/批（含 treeText 800 行渲染）
 *   notree/pack-XXX.json      无树资源，100 条/包（仅 title/platform/tmdbMeta/linkStatus）
 *   requeue 由 apply 阶段产生，重导出用 --ids <file>
 *
 * 幂等：默认跳过 identified/ 已有产物 + receipts/ 已落库的资源（progress 断点续跑）
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/export-review.mts --pilot          # 试点：3 树批 + 1 无树包（排除疑树）
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/export-review.mts --all            # 全量
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/export-review.mts --ids requeue.json --prefix rq  # 重导出指定资源
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
requireFromApp('dotenv').config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')
const { detectTreeContentKind } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/treeKind.js')
const { computeTreeBytes } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/tinyTree.js')

const args = process.argv.slice(2)
const PILOT = args.includes('--pilot')
const ALL = args.includes('--all')
const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
const IDS_FILE = argOf('--ids')
const ID_PREFIX = argOf('--prefix') || 'rq'
/** sweep 场景可压缩树文本（磁盘紧张时 --max-lines 150），默认与正式导出一致 */
const MAX_LINES_PER_TREE = Math.max(50, Number(argOf('--max-lines') || 800))

const TREE_BATCH_SIZE = 25
const NOTREE_PACK_SIZE = 100

const TINY_BYTES = 10 * 1024 * 1024

/** 递归现算文件数 + 渲染全路径缩进行（与 share-item-backfill/export-trees.mts 同构） */
function renderTree(node: any, prefix: string, depth: number, out: string[], counter: { files: number }): void {
  if (!node || out.length >= MAX_LINES_PER_TREE) return
  const children: any[] = Array.isArray(node.children) ? node.children : []
  for (const child of children) {
    if (out.length >= MAX_LINES_PER_TREE) { out.push('...(超出渲染上限，截断)'); return }
    const full = prefix ? `${prefix}/${child.name}` : String(child.name)
    if (child.type === 'dir') {
      out.push(`${'  '.repeat(depth)}${full}/`)
      renderTree(child, full, depth + 1, out, counter)
    } else {
      counter.files++
      out.push(`${'  '.repeat(depth)}${full}`)
    }
  }
}

function extractTmdbMeta(raw: any): { title: string; originalTitle: string | null; mediaType: string; year: number | null } | null {
  if (!raw || typeof raw !== 'object' || !raw.title) return null
  return { title: String(raw.title), originalTitle: raw.originalTitle ?? null, mediaType: String(raw.mediaType || 'movie'), year: raw.year ?? null }
}

async function main() {
  const Share = (db as any).models.Share
  const ShareItemMap = (db as any).models.ShareItemMap
  const batchesDir = path.resolve(__dirname, 'batches')
  const notreeDir = path.resolve(__dirname, 'notree')
  const identifiedDir = path.resolve(__dirname, 'identified')
  const receiptsDir = path.resolve(__dirname, 'receipts')
  for (const d of [batchesDir, notreeDir, identifiedDir, receiptsDir]) fs.mkdirSync(d, { recursive: true })

  // 幂等：已导出（identified 产物存在）或已落库（receipts 记录）的资源不再导出
  const doneShareIds = new Set<string>()
  for (const f of fs.readdirSync(identifiedDir).filter(f => f.endsWith('.review.json'))) {
    try {
      const p = JSON.parse(fs.readFileSync(path.resolve(identifiedDir, f), 'utf-8'))
      for (const r of p.results || []) if (r.shareId) doneShareIds.add(r.shareId)
    } catch { /* 产物损坏视为未完成，重新导出 */ }
  }
  for (const f of fs.readdirSync(receiptsDir).filter(f => f.endsWith('.done.json'))) {
    try {
      const p = JSON.parse(fs.readFileSync(path.resolve(receiptsDir, f), 'utf-8'))
      for (const id of p.appliedShareIds || []) doneShareIds.add(id)
    } catch { /* ignore */ }
  }
  console.log(`已有产物/回执的资源 ${doneShareIds.size} 条（跳过）`)

  const where: Record<string, any> = { deletedAt: null, aiReviewStatus: null }
  if (IDS_FILE) {
    const ids: string[] = JSON.parse(fs.readFileSync(path.resolve(__dirname, IDS_FILE), 'utf-8'))
    where.id = ids
    console.log(`定向重导出 ${ids.length} 条`)
  }

  const rows: any[] = await Share.findAll({
    where,
    attributes: ['id', 'title', 'platform', 'status', 'linkStatus', 'sourceType', 'manualMatch', 'tmdbMeta', 'fileTree'],
    order: [['createdAt', 'ASC']],
    raw: true
  })
  const todo = rows.filter((r: any) => !doneShareIds.has(r.id))
  console.log(`未审 ${rows.length} 条，待导出 ${todo.length} 条`)

  const treeRows: any[] = []
  const noTreeRows: any[] = []
  let tinyCount = 0
  for (const r of todo) {
    const ft = r.fileTree || null
    const tree = ft?.tree ?? null
    if (tree) {
      const bytes = computeTreeBytes(ft)
      const tiny = !bytes.known || bytes.bytes < TINY_BYTES
      if (tiny) tinyCount++
      treeRows.push({ ...r, tiny })
    } else {
      noTreeRows.push(r)
    }
  }
  console.log(`有树 ${treeRows.length}（疑树待重探 ${tinyCount}）/ 无树 ${noTreeRows.length}`)

  const nextNum = (dir: string, re: RegExp) => {
    const nums = fs.readdirSync(dir).filter(f => re.test(f)).map(f => Number(f.match(re)![1]))
    return String((nums.length ? Math.max(...nums) : 0) + 1)
  }

  let exported = 0
  const makeTreeBatch = (slice: any[]) => {
    const batchId = `batch-${nextNum(batchesDir, /^batch-(\d+)\.json$/).padStart(3, '0')}`
    const resources = slice.map((r: any) => {
      const ft = r.fileTree || {}
      const out: string[] = []
      const counter = { files: 0 }
      renderTree(ft.tree, '', 0, out, counter)
      return {
        id: r.id, title: r.title, platform: r.platform, status: r.status, linkStatus: r.linkStatus,
        tmdbMeta: extractTmdbMeta(r.tmdbMeta),
        treeKind: detectTreeContentKind(ft.tree),
        totalSize: ft.totalSize ?? null,
        realFileCount: counter.files,
        truncated: Boolean(ft.truncated) || out.length >= MAX_LINES_PER_TREE,
        suspectProbe: Boolean(r.tiny),
        treeText: out.join('\n')
      }
    })
    fs.writeFileSync(path.resolve(batchesDir, `${batchId}.json`), JSON.stringify({ batchId, exportedAt: new Date().toISOString(), resources }, null, 1), 'utf-8')
    console.log(`导出 ${batchId}：${resources.length} 条`)
    exported += resources.length
  }
  const makeNoTreePack = (slice: any[]) => {
    const packId = `pack-${nextNum(notreeDir, /^pack-(\d+)\.json$/).padStart(3, '0')}`
    const resources = slice.map((r: any) => ({
      id: r.id, title: r.title, platform: r.platform, status: r.status, linkStatus: r.linkStatus,
      tmdbMeta: extractTmdbMeta(r.tmdbMeta), hasTree: false
    }))
    fs.writeFileSync(path.resolve(notreeDir, `${packId}.json`), JSON.stringify({ batchId: packId, exportedAt: new Date().toISOString(), resources }, null, 1), 'utf-8')
    console.log(`导出 ${packId}：${resources.length} 条`)
    exported += resources.length
  }

  if (PILOT) {
    // 试点：非疑树的前 75 条 + 无树前 100 条
    for (let i = 0; i < 3; i++) {
      const slice = treeRows.filter(r => !r.tiny).slice(i * TREE_BATCH_SIZE, (i + 1) * TREE_BATCH_SIZE)
      if (slice.length) makeTreeBatch(slice)
    }
    if (noTreeRows.length) makeNoTreePack(noTreeRows.slice(0, NOTREE_PACK_SIZE))
  } else {
    for (let i = 0; i < treeRows.length; i += TREE_BATCH_SIZE) makeTreeBatch(treeRows.slice(i, i + TREE_BATCH_SIZE))
    for (let i = 0; i < noTreeRows.length; i += NOTREE_PACK_SIZE) makeNoTreePack(noTreeRows.slice(i, i + NOTREE_PACK_SIZE))
  }
  console.log(`本轮共导出 ${exported} 条`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
