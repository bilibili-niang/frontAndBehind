/**
 * item 回填 · 批次源文件重建（补救 batch-004 被编号 bug 覆盖）
 *
 * 背景：export-trees 早期按目录文件数累加编号，二次导出把 batches/batch-004.json 覆盖，
 * 而 identified/batch-004.items.json（23 资源 82 item）仍在——apply 需要同批次的
 * treeText 做路径回验，缺源文件则整批无法重跑/无法在生产回填。
 *
 * 本脚本按识别产物里的 shareId 集合，从库里重新渲染 treeText（与 export-trees 同一套
 * renderTree：全路径缩进行 + 800 行截断 + 真实文件数递归现算），重建 batches/batch-XXX.json。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/rebuild-batch-src.mts --batch batch-004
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

const args = process.argv.slice(2)
const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
const BATCH = argOf('--batch')
if (!BATCH) { console.error('--batch batch-XXX 必填'); process.exit(1) }
const MAX_LINES_PER_TREE = 800

/** 递归现算文件数 + 渲染全路径缩进行（与 export-trees.mts 同逻辑） */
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

async function main() {
  const Share = (db as any).models.Share
  const product = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'identified', `${BATCH}.items.json`), 'utf-8'))
  const shareIds = [...new Set((product.items || []).map((it: any) => String(it.shareId)))] as string[]
  console.log(`重建 ${BATCH}：识别产物覆盖 ${shareIds.length} 个资源`)

  const rows = await Share.findAll({ where: { id: shareIds }, attributes: ['id', 'title', 'platform', 'fileTree'] })
  if (rows.length !== shareIds.length) {
    console.warn(`警告：库里只找到 ${rows.length}/${shareIds.length} 个资源（缺失的将不进源文件，apply 会以「资源缺席」剔除其 item 路径）`)
  }
  const resources = rows.map((r: any) => {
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
  const file = path.resolve(__dirname, 'batches', `${BATCH}.json`)
  fs.writeFileSync(file, JSON.stringify({ batchId: BATCH, exportedAt: new Date().toISOString(), resources, rebuilt: true }, null, 1), 'utf-8')
  console.log(`已写 ${file}（${resources.length} 资源）`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
