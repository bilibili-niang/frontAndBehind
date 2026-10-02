/**
 * 疑树/无树重探脚本（用户要求 2026-10-02：怀疑文件树不对时更新文件树）
 *
 * 目标集（均为未审资源）：
 *   A. 有树但树体积未知或 <10MB（疑似当初探测不完整）且 linkStatus ∈ {0 未检测, 1 有效}
 *   B. 无树且 linkStatus ∈ {0, 3}（未检测/检测异常——可能只是当时网络问题，值得补探）
 *   （linkStatus=2 失效链接不探：探测必失败，白耗配额）
 *
 * 每条：verifyPanLink(fetchTree) → buildFileTreeColumn → 新树字节 > 旧树字节 → Share.update({fileTree})
 * 只写 fileTree 列（linkStatus 归链接检测管线所有，不越界）。
 * 断点：reprobe-done.json 记录已处理 shareId，重跑自动续。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/reprobe.mts [--concurrency=3]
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
const { verifyPanLink } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker.js')
const { buildFileTreeColumn } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.js')
const { computeTreeBytes } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/tinyTree.js')

const CONCURRENCY = Number(process.argv.find(a => a.startsWith('--concurrency='))?.split('=')[1] ?? 3)
const DONE_FILE = path.resolve(__dirname, 'reprobe-done.json')
const TINY_BYTES = 10 * 1024 * 1024

const done: Record<string, string> = fs.existsSync(DONE_FILE) ? JSON.parse(fs.readFileSync(DONE_FILE, 'utf-8')) : {}
const saveDone = () => fs.writeFileSync(DONE_FILE, JSON.stringify(done, null, 0), 'utf-8')

async function main() {
  const Share = (db as any).models.Share
  const rows: any[] = await Share.findAll({
    where: { deletedAt: null, aiReviewStatus: null },
    attributes: ['id', 'title', 'platform', 'url', 'extractCode', 'linkStatus', 'fileTree'],
    raw: true
  })
  const targets = rows.filter((r: any) => {
    if (done[r.id]) return false
    const ft = r.fileTree || null
    const tree = ft?.tree ?? null
    if (tree) {
      const bytes = computeTreeBytes(ft)
      const tiny = !bytes.known || bytes.bytes < TINY_BYTES
      return tiny && [0, 1].includes(r.linkStatus)
    }
    return [0, 3].includes(r.linkStatus)
  })
  console.log(`重探目标 ${targets.length} 条（并发 ${CONCURRENCY}）`)

  const stats = { updated: 0, keptOld: 0, probeFailed: 0 }
  let cursor = 0
  const worker = async () => {
    for (;;) {
      const i = cursor++
      if (i >= targets.length) return
      const r = targets[i]
      const short = String(r.title || '').slice(0, 30)
      try {
        const probed = await verifyPanLink(r.url, { extractCode: r.extractCode ?? undefined, fetchTree: true })
        const newTree = buildFileTreeColumn(probed)
        const oldFt = r.fileTree || null
        const oldBytes = computeTreeBytes(oldFt)
        if (newTree?.tree) {
          const newBytes = computeTreeBytes(newTree)
          if (!oldFt || (newBytes.known && newBytes.bytes > oldBytes.bytes)) {
            await Share.update({ fileTree: newTree }, { where: { id: r.id } })
            stats.updated++
            done[r.id] = `updated ${oldBytes.bytes}->${newBytes.bytes}`
            console.log(`  [${i + 1}/${targets.length}] 树已更新 ${oldBytes.bytes}→${newBytes.bytes}: ${short}`)
          } else {
            stats.keptOld++
            done[r.id] = 'kept-old'
          }
        } else {
          stats.keptOld++
          done[r.id] = 'no-new-tree'
        }
      } catch (e: any) {
        stats.probeFailed++
        done[r.id] = `probe-failed: ${String(e?.message || e).slice(0, 80)}`
        console.log(`  [${i + 1}/${targets.length}] 探测失败: ${short} — ${String(e?.message || e).slice(0, 60)}`)
      }
      if ((i + 1) % 10 === 0) saveDone()
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, CONCURRENCY) }, () => worker()))
  saveDone()
  console.log(`重探完成：更新 ${stats.updated} / 保留原树 ${stats.keptOld} / 探测失败 ${stats.probeFailed}`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
