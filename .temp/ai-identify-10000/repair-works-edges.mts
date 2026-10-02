/**
 * works 边修复脚本（2026-10-02 事故：回填 apply 传 evidence 对象违反 ItemService 字符串契约）
 *
 * 事故两层面：
 *   1. evidence 形态错误：apply-review 把 works[].evidence 包成 {paths:[...]}，
 *      upsertItemsFromWorks 的 String(w.evidence) 把它落成 "[object Object]"——7,595 条边证据全部损坏
 *   2. 垃圾单元误配：纯数字文件名单元（1.mp4~7.mp4）被 enrichWorks 拿去 TMDB 搜索，
 *      模糊命中冷门条目（如 bird5.mp4 → e:tmdb:1435431），三个合集被错误挂到同一垃圾条目下
 *
 * 修复：
 *   Phase A  拆边：删除 evidence 损坏且 share.aiReviewedAt >= 2026-10-02（本轮回填窗口）的边；
 *            随后清理因此孤儿化的条目（零边才删，硬删——share_item 无 paranoid）
 *   Phase B  重放：对受影响资源，从 identified/ 产物取 works——
 *            a. 垃圾单元过滤：剥扩展名后纯数字(≤3位) 或 TopNNN 压制组编号命名的单元跳过
 *            b. 全被过滤且树是「数字文件合集」时，按顶级目录名推断系列名+序号补 works（碟中谍1-7 → 碟中谍1..7）
 *            c. evidence 修为单条路径字符串（服务契约）；franchiseTitle=tmdbMeta 标题或推断系列名
 *            d. enrichWorks → syncShareItems 重挂（TMDB 缓存命中为主）
 *
 * 用法：../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/repair-works-edges.mts [--dry]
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
const { enrichWorks } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/enrich.js')
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')
const { detectTreeContentKind } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/treeKind.js')

const DRY = process.argv.includes('--dry')
const WINDOW_START = '2026-10-02 00:00:00'
const identifiedDir = path.resolve(__dirname, 'identified')

// ---- 识别产物索引：shareId → works ----
const productByShare = new Map<string, any[]>()
for (const f of fs.readdirSync(identifiedDir).filter(f => f.endsWith('.review.json'))) {
  try {
    const j = JSON.parse(fs.readFileSync(path.resolve(identifiedDir, f), 'utf-8'))
    for (const r of j.results || []) {
      if (Array.isArray(r.works) && r.works.length > 0) productByShare.set(r.shareId, r.works)
    }
  } catch { /* 损坏产物跳过（审计已验证 227 个全合格） */ }
}
console.log(`识别产物索引：${productByShare.size} 个资源带 works`)

/** 垃圾单元判定：剥扩展名后纯数字(≤3位) 或 TopNNN 压制组编号 */
const EXT_RE = /\.\(?(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|m4a|mp3|wav|rar|zip|pdf|epub|exe|apk|iso|mpg)\)?$/i
const isJunkTitle = (t: string) => {
  const s = String(t).replace(EXT_RE, '').trim()
  return /^[0-9]{1,3}$/.test(s) || /^top\s*[0-9]{1,4}\b/i.test(s)
}

/** 目录名解析「系列名+起止序号」：碟中谍1-7 / 惊声尖笑（1-5）合集 / 谍影重重1-5 */
function parseSeriesRange(name: string): { series: string; from: number; to: number } | null {
  const m = String(name).match(/^(.{1,40}?)[\s（(]*?(\d{1,2})\s*[-~—至]\s*(\d{1,2})[\)）]?\s*(?:部|合集|系列|全)*[^0-9]{0,6}$/)
  if (!m) return null
  const from = Number(m[2]); const to = Number(m[3])
  const series = m[1].replace(EXT_RE, '').replace(/[\s:：·\-]+$/, '').trim()
  if (!series || from < 1 || to < from || to - from > 60) return null
  return { series, from, to }
}

/** 从 fileTree 收集顶级目录 + 各目录下数字命名的视频文件（保持树顺序） */
function collectDigitFiles(tree: any): Array<{ dirName: string; files: Array<{ num: number; path: string }> }> {
  const out: Array<{ dirName: string; files: Array<{ num: number; path: string }> }> = []
  const VIDEO_RE = /\.(mp4|mkv|avi|rmvb|ts|mov|wmv|flv|mpg)$/i
  const walk = (node: any, prefix: string, depth: number) => {
    if (!node || depth > 2) return
    for (const c of node.children ?? []) {
      const full = prefix ? `${prefix}/${c.name}` : String(c.name)
      if (c.type === 'dir') {
        const files: Array<{ num: number; path: string }> = []
        for (const f of c.children ?? []) {
          if (f.type !== 'file') continue
          const num = Number(String(f.name).replace(EXT_RE, '').match(/^(\d{1,3})$/)?.[1])
          if (Number.isFinite(num) && VIDEO_RE.test(String(f.name))) files.push({ num, path: full + '/' + f.name })
        }
        if (files.length >= 2) out.push({ dirName: String(c.name), files })
        walk(c, full, depth + 1)
      }
    }
  }
  walk(tree, '', 0)
  return out
}

async function main() {
  const Share = (db as any).models.Share
  const ShareItem = (db as any).models.ShareItem
  const ShareItemMap = (db as any).models.ShareItemMap

  // ---- Phase A：拆损坏边 ----
  // JSON 列上的 LIKE/JSON 谓词形态不稳，直接全量拉取后 JS 过滤（2.9 万行，秒级）
  const allEdges: any[] = await ShareItemMap.findAll({ attributes: ['id', 'itemId', 'shareId', 'evidence'], raw: true })
  const brokenEdges = allEdges.filter((e: any) => JSON.stringify(e.evidence?.paths || []).includes('[object Object]'))
  const edgeIds = brokenEdges.map((e: any) => e.id)
  // 重放集：识别产物带 works 且审查时间在窗口内的资源（不依赖损坏边尚存——拆边后重入仍能重放）
  const candidateIds = [...productByShare.keys()]
  const inWindow: any[] = await Share.findAll({ where: { id: candidateIds, aiReviewedAt: { [Op.gte]: new Date(WINDOW_START) } }, attributes: ['id'], raw: true })
  const windowSet = new Set(inWindow.map((r: any) => r.id))
  const toDelete = brokenEdges.filter((e: any) => windowSet.has(e.shareId))
  console.log(`Phase A：损坏边 ${brokenEdges.length}（窗口内 ${toDelete.length}，涉及资源 ${windowSet.size}）${DRY ? '（dry 不写）' : ''}`)

  const touchedItemIds = new Set<string>(toDelete.map((e: any) => e.itemId))
  if (!DRY && toDelete.length) {
    for (let i = 0; i < toDelete.length; i += 500) {
      await ShareItemMap.destroy({ where: { id: toDelete.slice(i, i + 500).map((e: any) => e.id) } })
    }
    // 孤儿条目清理：本轮触碰过的条目里零边的硬删
    const still = await ShareItemMap.findAll({ where: { itemId: [...touchedItemIds] }, attributes: ['itemId'], group: 'itemId', raw: true })
    const stillSet = new Set(still.map((r: any) => r.itemId))
    const orphanIds = [...touchedItemIds].filter(id => !stillSet.has(id))
    for (let i = 0; i < orphanIds.length; i += 500) {
      await ShareItem.destroy({ where: { id: orphanIds.slice(i, i + 500) } })
    }
    console.log(`  已删边 ${toDelete.length}，孤儿条目清理 ${orphanIds.length}`)
  }

  // ---- Phase B：重放 works（4 路并发：瓶颈在 enrichWorks 的 TMDB 请求间隔）----
  const stats = { shares: 0, replayed: 0, junkSkipped: 0, inferredCollections: 0, empty: 0 }
  const shareList = [...windowSet]
  let cursor = 0
  const replayWorker = async () => {
    for (;;) {
      const i = cursor++
      if (i >= shareList.length) return
      const shareId = shareList[i]
      stats.shares++
      const productWorks = productByShare.get(shareId) || []
      if (productWorks.length === 0) { stats.empty++; continue }
      const share: any = await Share.findByPk(shareId, { attributes: ['id', 'title', 'tmdbMeta', 'fileTree', 'aiReviewResult'], raw: true })
      if (!share) continue
      const treeKind = share.aiReviewResult?.treeKind ?? 'unknown'
      const tmdbMeta = share.tmdbMeta ?? null

      const good = productWorks.filter((w: any) => !isJunkTitle(w.title))
      stats.junkSkipped += productWorks.length - good.length
      let works: any[] = good.map((w: any) => ({
        title: String(w.title), kind: w.kind, seasonNumber: w.seasonNumber || 0,
        confidence: w.confidence ?? 0.7,
        evidence: (w.paths && w.paths[0]) ? String(w.paths[0]) : null,
        sizeHint: null
      }))
      let franchise = tmdbMeta?.title ?? null

      // 数字合集推断：全部单元都是垃圾且树里能解析出「系列名+序号」
      if (works.length === 0 && share.fileTree?.tree) {
        const tree = share.fileTree.tree
        const groups = collectDigitFiles(tree)
        for (const g of groups) {
          const parsed = parseSeriesRange(g.dirName)
          if (!parsed) continue
          for (const f of g.files) {
            const n = f.num >= parsed.from && f.num <= parsed.to ? f.num : parsed.from + g.files.indexOf(f)
            works.push({ title: `${parsed.series}${n}`, kind: 'movie', seasonNumber: 0, confidence: 0.6, evidence: f.path, sizeHint: null })
          }
          franchise = franchise ?? parsed.series
          stats.inferredCollections++
        }
      }
      if (works.length === 0) { stats.empty++; continue }
      if (DRY) { stats.replayed++; continue }

      const container: Record<string, any> = { works, franchiseTitle: franchise, treeKind }
      await enrichWorks(container, treeKind as any)
      await shareItemService.syncShareItems(shareId, tmdbMeta, container.works as any)
      stats.replayed++
      if (stats.replayed % 100 === 0) console.log(`  进度 ${stats.replayed}/${shareList.length}`)
    }
  }
  if (!DRY) await Promise.all(Array.from({ length: Number(process.argv.find(a => a.startsWith('--concurrency='))?.split('=')[1] ?? 4) }, () => replayWorker()))
  console.log(`Phase B：资源 ${stats.shares}｜重放 ${stats.replayed}｜垃圾单元剔除 ${stats.junkSkipped}｜数字合集推断 ${stats.inferredCollections}｜无 works ${stats.empty}${DRY ? '（dry）' : ''}`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
