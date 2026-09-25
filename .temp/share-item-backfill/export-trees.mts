/**
 * item 化存量回填 · 树导出脚本（.docs/09-22/资源item化模型重构需求实现文档.md 步骤 3）
 *
 * 把有树资源的文件树导出为识别批次文件，供 ZCode agent 逐批识别 item。
 * 导出口径（D3 拍板）：上架 + 活链 + 已有树；跳过 share_item 已有条目的资源（增量幂等）。
 * 每资源渲染全路径缩进行（截断 800 行 + 截断标记），真实文件数递归现算（fileTree.fileCount 不可信）。
 *
 * 产物：batches/batch-XXX.json = { batchId, exportedAt, resources: [{ id, title, platform, totalSize,
 *         realFileCount, truncated, treeText }] }
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/export-trees.mts                # 默认导 1 批(25条)
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/export-trees.mts --batches 3    # 导 3 批
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/export-trees.mts --platform BAIDU
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { Op } = requireFromApp('sequelize')

const args = process.argv.slice(2)
const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
const BATCH_SIZE = Math.max(1, Number(argOf('--batch-size') || 25))
const BATCH_COUNT = Math.max(1, Number(argOf('--batches') || 1))
const PLATFORM = argOf('--platform')
const MAX_LINES_PER_TREE = 800

/** 递归现算文件数 + 渲染全路径缩进行 */
function renderTree(node: any, prefix: string, depth: number, out: string[], counter: { files: number }): void {
  if (!node || out.length >= MAX_LINES_PER_TREE) return
  const children: any[] = Array.isArray(node.children) ? node.children : []
  for (const child of children) {
    if (out.length >= MAX_LINES_PER_TREE) { out.push('...(超出渲染上限，截断)'); return }
    const full = prefix ? `${prefix}/${child.name}` : String(child.name)
    const isDir = child.type === 'dir'
    if (isDir) {
      out.push(`${'  '.repeat(depth)}${full}/`)
      renderTree(child, full, depth + 1, out, counter)
    } else {
      counter.files++
      out.push(`${'  '.repeat(depth)}${full}`)
    }
  }
}

/** 收集全部合法路径（用于识别产物的证据回验）不在此处做——apply 脚本按 treeText 行反查即可 */
async function main() {
  const Share = (db as any).models.Share
  const ShareItem = (db as any).models.ShareItem
  const outDir = path.resolve(__dirname, 'batches')
  fs.mkdirSync(outDir, { recursive: true })

  // 0923 规范化后 share_item 无 shareId 列，已完成资源从边表取
  const ShareItemMap = (db as any).models.ShareItemMap
  const existing = await ShareItemMap.findAll({ attributes: ['shareId'], group: 'shareId', raw: true })
  const doneShareIds = new Set(existing.map((r: any) => r.shareId))
  console.log(`已有 item 的资源 ${doneShareIds.size} 条（跳过）`)

  const where: Record<string, any> = {
    status: 0,
    linkStatus: 1,
    [Op.and]: [{ fileTree: { [Op.ne]: null } }, { 'fileTree.tree': { [Op.ne]: 'null' } }, { 'fileTree.tree': { [Op.ne]: null } }]
  }
  if (PLATFORM) where.platform = PLATFORM.toUpperCase()

  const rows = await Share.findAll({
    where,
    attributes: ['id', 'title', 'platform', 'fileTree'],
    order: [['createdAt', 'ASC']]
  })
  // 空壳过滤（0925 落实台账建议②）：文件全部为非媒体扩展（apk/二维码图/txt 引流等）
  // 的资源跳过导出——它们不出 item 却永久占用批次位。媒体 = 视频/音频/电子书扩展
  const MEDIA_EXT = new Set(['mp4','mkv','avi','rmvb','rm','mov','wmv','flv','ts','m2ts','mpg','mpeg','iso','m2ts','mp3','flac','ape','wav','ogg','m4a','pdf','epub','mobi','azw3'])
  const hasMediaFile = (node: any): boolean => {
    for (const child of node?.children ?? []) {
      if (child.type === 'dir') { if (hasMediaFile(child)) return true }
      else {
        const ext = String(child.name ?? '').split('.').pop()?.toLowerCase() ?? ''
        if (MEDIA_EXT.has(ext)) return true
      }
    }
    return false
  }
  const shellSkipped = { n: 0 }
  const todo = rows.filter((r: any) => {
    if (doneShareIds.has(r.id)) return false
    const ft = r.get ? r.get({ plain: true }).fileTree : r.fileTree
    if (!hasMediaFile(ft?.tree)) { shellSkipped.n++; return false }
    return true
  })
  if (shellSkipped.n) console.log(`空壳过滤：${shellSkipped.n} 条非媒体资源跳过`)
  console.log(`有树上架活链 ${rows.length} 条，待识别 ${todo.length} 条`)

  let exported = 0
  for (let b = 0; b < BATCH_COUNT && todo.length > 0; b++) {
    const slice = todo.splice(0, BATCH_SIZE)
    // 编号取目录既有最大编号 +1（早先用文件数累加会覆盖同名旧批次，曾致 batch-004 导出被覆盖）
    const existingNums = fs.readdirSync(outDir)
      .filter(f => /^batch-\d+\.json$/.test(f))
      .map(f => Number(f.match(/^batch-(\d+)\.json$/)![1]))
    const next = (existingNums.length ? Math.max(...existingNums) : 0) + 1
    const batchId = `batch-${String(next).padStart(3, '0')}`
    const resources = slice.map((r: any) => {
      const ft = r.get({ plain: true }).fileTree || {}
      const out: string[] = []
      const counter = { files: 0 }
      renderTree(ft.tree, '', 0, out, counter)
      return {
        id: r.id,
        title: r.title,
        platform: r.platform,
        totalSize: ft.totalSize ?? null,
        storedFileCount: ft.fileCount ?? null,
        realFileCount: counter.files,
        truncated: Boolean(ft.truncated) || out.length >= MAX_LINES_PER_TREE,
        treeText: out.join('\n')
      }
    })
    const file = path.resolve(outDir, `${batchId}.json`)
    fs.writeFileSync(file, JSON.stringify({ batchId, exportedAt: new Date().toISOString(), resources }, null, 1), 'utf-8')
    console.log(`导出 ${batchId}：${resources.length} 条 → ${file}`)
    exported += resources.length
  }
  console.log(`本轮共导出 ${exported} 条，剩余待识别 ${todo.length} 条`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
