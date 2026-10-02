/**
 * 审查产物落库脚本（.temp/ai-identify-10000）
 *
 * 输入：identified/<batchId>.review.json（ZCode agent 按 AGENT_PROTOCOL.md 产出）
 *   { batchId, results: [{ shareId, review: {kind,match,matchConfidence,matchEvidence,suggestedTitle,legal,legalConfidence,legalCategory,legalEvidence},
 *                          works: [{title,kind,seasonNumber,confidence,paths}], suspectTree: {reason}|null }] }
 *
 * 每条处理（与 AiReviewService llm 引擎行为逐项对齐）：
 *   1. 证据回验：matchEvidence/legalEvidence/works.paths 与批次 treeText 路径集合匹配（缩进/NBSP/大小写兼容），无效剔除
 *   2. 内容黑名单预检（CONTENT_BLOCKLIST，与 AiReviewService 同名单）：命中 → offline_illegal + status=1，跳过 agent 结论
 *   3. 疑树 suspectTree → 重探一次：新树 ≥ max(2×旧, 10MB) → 写 fileTree + 记入 requeue.json（该条保持未审，重导重审）
 *      重探失败/改善不足 → 保留原树按原识别落库，result 附 suspectNote
 *   4. mapStatus（0.85 阈值状态机，与线上一致）→ aiReviewStatus；offline_illegal 时 status=1
 *   5. works 非空 → enrichWorks（TMDB 富化）→ syncShareItems（item 化，与线上一条链路）
 *   6. 写 aiReviewStatus/aiReviewResult/aiReviewedAt（永不写 tmdbMeta）
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/apply-review.mts --file identified/batch-901.review.json --dry
 *   ../../node_modules/.bin/tsx ../../../.temp/ai-identify-10000/apply-review.mts --file identified/batch-901.review.json
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
requireFromApp('dotenv').config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { mapStatus } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/CodeReview/status.js')
const { detectTreeContentKind } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/treeKind.js')
const { enrichWorks } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/enrich.js')
const { computeTreeBytes } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/tinyTree.js')
const { verifyPanLink } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panLinkChecker.js')
const { buildFileTreeColumn } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.js')
const { shareItemService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.js')

const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const FORCE = args.includes('--force') // 重落库：忽略 stale（DB 已有审查结果仍按本产物覆写）
const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
const FILE = argOf('--file')
if (!FILE) { console.error('--file identified/xxx.review.json 必填'); process.exit(1) }

const TINY_BYTES = 10 * 1024 * 1024
/** 与 AiReviewService.CONTENT_BLOCKLIST 同名单（该常量未导出，改动需两处同步） */
const CONTENT_BLOCKLIST = ['内衣秀', '比基尼模特', '比基尼大赛', '大尺度写真']

const clamp01 = (v: any) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : 0.5)
const normWs = (s: string) => String(s).replace(/[\u00a0\u2002-\u200a\u202f\u3000]/g, ' ')

/** 批次 treeText → 全量候选路径集合（缩进逐档剥离 + 目录尾斜杠兼容 + 大小写不敏感） */
function pathSetOfTreeText(treeText: string): Set<string> {
  const set = new Set<string>()
  for (const line of String(treeText || '').split('\n')) {
    const raw = line.replace(/\s+$/, '')
    if (!raw.trim() || raw.trim().startsWith('...')) continue
    const body = raw.replace(/\/$/, '')
    for (let k = 0; k <= 20; k++) {
      const prefix = '  '.repeat(k)
      if (!body.startsWith(prefix)) break
      set.add(normWs(body.slice(prefix.length)).toLowerCase())
    }
  }
  return set
}
const pathValid = (set: Set<string>, p: string) => set.has(normWs(String(p).replace(/\/$/, '')).toLowerCase())

async function main() {
  const Share = (db as any).models.Share
  const src = path.resolve(__dirname, FILE)
  const payload = JSON.parse(fs.readFileSync(src, 'utf-8'))
  const batchId: string = payload.batchId
  const results: any[] = payload.results || []

  // 批次源文件（batches/ 或 notree/）提供 treeText——证据回验以此为准
  let srcData: any = null
  for (const dir of ['batches', 'notree']) {
    const p = path.resolve(__dirname, dir, `${batchId}.json`)
    if (fs.existsSync(p)) { srcData = JSON.parse(fs.readFileSync(p, 'utf-8')); break }
  }
  if (!srcData) { console.error(`找不到批次源文件 ${batchId}.json`); process.exit(1) }
  const isTreeBatch = !!String(srcData.resources?.[0]?.treeText ?? '')
  const resById = new Map<string, any>((srcData.resources || []).map((r: any) => [r.id, r]))
  const pathCache = new Map<string, Set<string>>()
  const pathsOf = (shareId: string): Set<string> => {
    if (!pathCache.has(shareId)) pathCache.set(shareId, pathSetOfTreeText(resById.get(shareId)?.treeText || ''))
    return pathCache.get(shareId)!
  }

  const requeueFile = path.resolve(__dirname, 'requeue.json')
  const requeue: string[] = fs.existsSync(requeueFile) ? JSON.parse(fs.readFileSync(requeueFile, 'utf-8')) : []

  console.log(`${batchId}：识别产物 ${results.length} 条（树批=${isTreeBatch}）${DRY ? '（dry 只验不写）' : ''}`)
  const stats = { applied: 0, stale: 0, missing: 0, blocklist: 0, requeued: 0, offline: 0, unbound: 0, suspicious: 0, passed: 0,
    worksItems: 0, droppedPaths: 0, suspectReprobeFail: 0 }

  const processOne = async (r: any) => {
    const share: any = await Share.findByPk(r.shareId, {
      attributes: ['id', 'title', 'platform', 'url', 'extractCode', 'status', 'linkStatus', 'manualMatch', 'tmdbMeta', 'fileTree', 'aiReviewStatus']
    })
    if (!share) { stats.missing++; return }
    if (!FORCE && share.aiReviewStatus != null) { stats.stale++; return }

    // 证据回验（树批）：无效路径剔除并计数
    let matchEvidence: string[] = r.review?.matchEvidence ?? []
    let legalEvidence: string[] = r.review?.legalEvidence ?? []
    let works: any[] = Array.isArray(r.works) ? r.works : []
    if (isTreeBatch) {
      const set = pathsOf(r.shareId)
      const okMe = matchEvidence.filter((p: string) => pathValid(set, p))
      const okLe = legalEvidence.filter((p: string) => pathValid(set, p))
      stats.droppedPaths += matchEvidence.length - okMe.length + legalEvidence.length - okLe.length
      matchEvidence = okMe
      legalEvidence = okLe
      works = works
        .map((w: any) => {
          const okPaths = (Array.isArray(w.paths) ? w.paths : []).filter((p: string) => pathValid(set, p))
          stats.droppedPaths += (Array.isArray(w.paths) ? w.paths.length : 0) - okPaths.length
          return { ...w, paths: okPaths }
        })
        .filter((w: any) => w.title && w.paths.length > 0)
    } else {
      works = []
    }

    const sharePlain = share.get({ plain: true })
    const title: string = sharePlain.title || ''
    const tree = sharePlain.fileTree?.tree ?? null
    const treeKind = tree ? detectTreeContentKind(tree) : 'unknown'
    const tmdbMeta = sharePlain.tmdbMeta ?? null

    // 内容黑名单预检（与 AiReviewService 同判）：标题+树全文命中即 offline_illegal
    const hay = `${title}\n${resById.get(r.shareId)?.treeText || ''}`
    const blockHits = CONTENT_BLOCKLIST.filter((k) => hay.includes(k))

    // 疑树重探：新树 ≥ max(2×旧,10MB) 才认数（改善不足保留原树照常落库）
    let suspectNote: string | null = null
    if (!DRY && r.suspectTree?.reason && tree) {
      try {
        const probed = await verifyPanLink(sharePlain.url, { extractCode: sharePlain.extractCode ?? undefined, fetchTree: true })
        const newTree = buildFileTreeColumn(probed)
        if (newTree?.tree) {
          const oldB = computeTreeBytes(sharePlain.fileTree)
          const newB = computeTreeBytes(newTree)
          if (newB.known && newB.bytes >= Math.max(2 * Math.max(oldB.bytes, 1), TINY_BYTES)) {
            await Share.update({ fileTree: newTree }, { where: { id: r.shareId } })
            if (!requeue.includes(r.shareId)) requeue.push(r.shareId)
            fs.writeFileSync(requeueFile, JSON.stringify(requeue, null, 0), 'utf-8')
            // 从本产物中移除该条并回写文件（export 幂等靠 identified 产物，须同步摘除）
            payload.results = payload.results.filter((x: any) => x.shareId !== r.shareId)
            fs.writeFileSync(src, JSON.stringify(payload, null, 1), 'utf-8')
            stats.requeued++
            console.log(`  [疑树重探成功→重排] ${r.shareId.slice(0, 8)} ${oldB.bytes}→${newB.bytes}（${r.suspectTree.reason}）`)
            return
          }
        }
        stats.suspectReprobeFail++
        suspectNote = `疑树复核未改善（${r.suspectTree.reason}），按原树审查`
      } catch (e: any) {
        stats.suspectReprobeFail++
        suspectNote = `疑树重探失败（${r.suspectTree.reason}）：${String(e?.message || e).slice(0, 80)}，按原树审查`
      }
    }

    // 结论装配（clamp 与 prompts.parseReviewOutput 同口径）
    const review = {
      kind: typeof r.review?.kind === 'string' && r.review.kind ? r.review.kind : 'other',
      match: r.review?.match ?? 'not_applicable',
      matchConfidence: clamp01(r.review?.matchConfidence),
      matchEvidence,
      suggestedTitle: r.review?.suggestedTitle ?? null,
      legal: r.review?.legal ?? 'legal',
      legalConfidence: clamp01(r.review?.legalConfidence),
      legalCategory: r.review?.legalCategory ?? null,
      legalEvidence
    }
    let aiReviewStatus: string
    let aiReviewResult: Record<string, any>
    if (blockHits.length > 0) {
      aiReviewStatus = 'offline_illegal'
      aiReviewResult = {
        kind: review.kind, match: 'not_applicable', matchConfidence: 0, matchEvidence: [], suggestedTitle: null,
        legal: 'illegal', legalConfidence: 1, legalCategory: 'porn', legalEvidence: [`命中内容黑名单关键字: ${blockHits.join('、')}`],
        blocklist: blockHits, keywords: { actors: [], tags: [] }
      }
      stats.blocklist++
    } else if (!tree && isTreeBatch) {
      // 导出时有树、落库时树没了（并发窗口）：与 AiReviewService no_tree 同语义
      aiReviewStatus = 'passed'
      aiReviewResult = { skipped: 'no_tree' }
    } else {
      aiReviewStatus = mapStatus(review, Boolean(sharePlain.manualMatch))
      aiReviewResult = { ...review, franchiseTitle: tmdbMeta?.title ?? null, treeKind }
      if (suspectNote) aiReviewResult.suspectNote = suspectNote
      if (works.length > 0) {
        ;(aiReviewResult as any).works = works.map((w: any) => ({
          title: String(w.title).trim(), kind: typeof w.kind === 'string' ? w.kind : 'other',
          seasonNumber: Number(w.seasonNumber) >= 1 ? Math.floor(Number(w.seasonNumber)) : 0,
          confidence: clamp01(w.confidence),
          // ItemService.upsertItemsFromWorks 契约：evidence 是单条路径字符串（String(w.evidence) 直接入库）
          evidence: w.paths[0] ? String(w.paths[0]) : null, sizeHint: w.sizeHint ?? null
        }))
        ;(aiReviewResult as any).franchiseTitle = tmdbMeta?.title ?? null
        ;(aiReviewResult as any).treeKind = treeKind
        if (!DRY) {
          await enrichWorks(aiReviewResult as any, treeKind as any)
          await shareItemService.syncShareItems(r.shareId, tmdbMeta, (aiReviewResult as any).works as any)
          stats.worksItems += (aiReviewResult as any).works.length
        }
        // 落库前剥除运输字段（P5-8.8 教训，与线上一致）
        delete (aiReviewResult as any).works
        delete (aiReviewResult as any).worksCount
      }
    }

    if (DRY) { stats.applied++; return }
    const update: Record<string, unknown> = {
      aiReviewStatus,
      aiReviewResult,
      aiReviewedAt: new Date()
    }
    if (aiReviewStatus === 'offline_illegal') { update.status = 1; stats.offline++ }
    else if (aiReviewStatus === 'unbound') stats.unbound++
    else if (aiReviewStatus === 'suspicious') stats.suspicious++
    else stats.passed++
    await Share.update(update, { where: { id: r.shareId } })
    stats.applied++
  }

  // 并发 4：瓶颈在 enrichWorks 的 TMDB 请求间隔，4 路恰好压满限速余量
  let cursor = 0
  const failedIds: string[] = []
  const worker = async () => {
    for (;;) {
      const i = cursor++
      if (i >= results.length) return
      try { await processOne(results[i]) } catch (e: any) {
        console.log(`  [单条失败] ${results[i]?.shareId?.slice(0, 8)}: ${String(e?.message || e).slice(0, 120)}`)
        failedIds.push(results[i].shareId)
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, () => worker()))

  console.log(`结果：落库 ${stats.applied}（offline=${stats.offline} unbound=${stats.unbound} suspicious=${stats.suspicious} passed=${stats.passed}）` +
    ` 黑名单 ${stats.blocklist} 疑树重排 ${stats.requeued} 重探未改善 ${stats.suspectReprobeFail} works ${stats.worksItems} 项` +
    ` 剔除无效路径 ${stats.droppedPaths} 已审跳过 ${stats.stale} 资源缺失 ${stats.missing}${DRY ? '（dry 全程未写库）' : ''}`)

  if (!DRY) {
    // 失败条摘出：不进回执、不留在产物里——最终 sweep 重导出时它们仍是未审，会被自动再捞
    if (failedIds.length) {
      payload.results = payload.results.filter((x: any) => !failedIds.includes(x.shareId))
      console.log(`  ⚠ ${failedIds.length} 条落库失败，已从回执摘除（留待 sweep 重导出）：${failedIds.map((i) => i.slice(0, 8)).join(',')}`)
    }
    // 回执：export 幂等 + 进度统计依据（仅收录真正 resolved 的：含 stale——生产 cron 抢先审完也算有主）
    const appliedShareIds = payload.results.map((x: any) => x.shareId)
    fs.writeFileSync(path.resolve(__dirname, 'receipts', `${batchId}.done.json`),
      JSON.stringify({ batchId, finishedAt: new Date().toISOString(), stats, appliedShareIds }, null, 1), 'utf-8')
    // 产物文件收敛为已落库清单（防 export 重复导出已处理资源）
    fs.writeFileSync(src, JSON.stringify({ batchId, applied: true, results: payload.results }, null, 1), 'utf-8')
  }
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
