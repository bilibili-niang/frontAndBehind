/**
 * item 化存量回填 · 落库脚本（.docs/09-22/资源item化模型重构需求实现文档.md 步骤 3）
 *
 * 输入：identified/batch-XXX.items.json（ZCode agent 识别产物）：
 *   { batchId, items: [{ shareId, title, kind, seasonNumber, confidence,
 *                        paths: string[],
 *                        match?: { source, externalId, verified: boolean, note? } }] }
 *
 * 处理（每条 item）：
 *   1. 证据回验：paths 逐条与该资源树的真实路径集合精确匹配（大小写不敏感），无效路径剔除并计数
 *   2. 元数据获取优先级：
 *      a. match.verified=true（agent 比对存量 share_film 刮削信息后判定匹配）→ 直接复用 film 行元数据，
 *         matchStatus='verified'（需求2：已有刮削信息经 AI 校验后复用）
 *      b. match 提供了 source/externalId → 直接写入（agent 已核对），matchStatus='matched'
 *      c. 无 match → 按 kind 刮削：movie/tv 走 TmdbMetaService.enrichByTitle（带缓存），
 *         game 走 RAWG，book/comic 走 Google Books；命中 matchStatus='matched'（dice≥0.3 或包含关系），
 *         未命中 'notFound'；software/course/music/other 不刮削，保持 'pending'
 *   3. 规范化模型写入（条目实体 + 关联边表，shareId/evidence/contentConfidence 不再进 share_item）：
 *      a. 条目 share_item 按 groupKey（shared/itemGroupKey 计算，与后端读路径同源）resolve-or-create；
 *         已存在则元数据合并——可空字段 null 才补、matchStatus 只升不降（verified>matched>pending/notFound）、
 *         matchConfidence 冲突取高者
 *      b. 边表 share_item_map（uk itemId+shareId）resolve-or-create；已存在则 evidence.paths 并集、
 *         contentConfidence 取新
 *      --dry 全程只读（findOne 模拟 resolve，合并判定照算、只统计将发生的写动作）
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/apply-items.mts --batch batch-001        # 正式
 *   ../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/apply-items.mts --batch batch-001 --dry  # 只验不写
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
const { tmdbMetaService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.js')
const { getMetaProvider } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/index.js')
// groupKey 计算与后端 Repository/Service 同源（纯函数），保证条目唯一键口径一致
const { itemGroupKey } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey.js')

const args = process.argv.slice(2)
const DRY = args.includes('--dry')
const argOf = (flag: string) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : undefined }
const BATCH = argOf('--batch')
if (!BATCH) { console.error('--batch batch-XXX 必填'); process.exit(1) }

/** matchStatus 只升不降的秩（verified > matched > pending/notFound） */
const STATUS_RANK: Record<string, number> = { verified: 3, matched: 2, pending: 1, notFound: 1 }
/** 可为空、按「null 才补」合并的条目元数据字段（title/kind/seasonNumber 参与键，externalSource/externalId 同键等价，均不参与合并） */
const FILL_IF_EMPTY_FIELDS = ['originalTitle', 'year', 'releaseDate', 'posterPath', 'overview', 'voteAverage', 'genres', 'extraMeta']

/** bigram dice 相似度（与 enrich/titleMatcher 口径一致的轻量版） */
function dice(a: string, b: string): number {
  const norm = (s: string) => s.toLowerCase().replace(/[\s·．.，,：:～~\-—_(（[【]|\d{3,4}p|4k|1080|720|hd|蓝光|无删减|国语|中字|双语/g, '')
  const sa = norm(a), sb = norm(b)
  if (!sa || !sb) return 0
  if (sa.includes(sb) || sb.includes(sa)) return 0.9
  const grams = (s: string) => { const g = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const t = s.slice(i, i + 2); g.set(t, (g.get(t) || 0) + 1) } return g }
  const ga = grams(sa), gb = grams(sb)
  let hit = 0
  for (const [g, n] of ga) hit += Math.min(n, gb.get(g) || 0)
  return (2 * hit) / ([...ga.values()].reduce((x, y) => x + y, 0) + [...gb.values()].reduce((x, y) => x + y, 0)) || 0
}

/** 把树文本行还原为路径集合（行 = 缩进 + 全路径） */
function pathSetOfTreeText(treeText: string): Set<string> {
  const set = new Set<string>()
  for (const line of (treeText || '').split('\n')) {
    const p = line.replace(/^\s+/, '')
    if (p && !p.startsWith('...')) set.add(p.toLowerCase())
  }
  return set
}

/** 按 kind 刮削（返回写入字段或 null=未命中） */
async function scrape(kind: string, title: string): Promise<Record<string, any> | null> {
  if (kind === 'movie' || kind === 'tv') {
    const meta = await tmdbMetaService.enrichByTitle(title)
    if (meta && !meta.notFound && meta.tmdbId > 0) {
      return { externalSource: 'tmdb', externalId: String(meta.tmdbId), matchStatus: 'matched', matchConfidence: 0.8,
        originalTitle: meta.originalTitle, year: meta.year, releaseDate: meta.releaseDate, posterPath: meta.posterPath,
        overview: meta.overview || null, voteAverage: meta.voteAverage, genres: meta.genres || null }
    }
    return null
  }
  const source = kind === 'game' ? 'game' : (kind === 'book' || kind === 'comic') ? 'googlebooks' : null
  if (!source) return null
  const res = await getMetaProvider(source).search(title, 'multi', 1)
  const hit = (res.results || []).find((r: any) => dice(r.title, title) >= 0.3 || dice(r.originalTitle || '', title) >= 0.3)
    || (res.results || [])[0]
  if (hit) {
    return { externalSource: source === 'game' ? 'rawg' : 'googlebooks', externalId: String(hit.externalId),
      matchStatus: 'matched', matchConfidence: 0.75, originalTitle: hit.originalTitle, year: hit.year,
      releaseDate: hit.releaseDate, posterPath: hit.posterPath, overview: hit.overview || null,
      voteAverage: hit.voteAverage, genres: hit.genres || null }
  }
  return null
}

/** 存量 film 元数据复用（match.verified=true 时） */
async function filmMetaOf(shareId: string, title: string): Promise<Record<string, any> | null> {
  const ShareFilmMap = (db as any).models.ShareFilmMap
  const ShareFilm = (db as any).models.ShareFilm
  const edges = await ShareFilmMap.findAll({ where: { shareId }, attributes: ['filmId'], raw: true })
  if (!edges.length) return null
  const films = await ShareFilm.findAll({ where: { id: edges.map((e: any) => e.filmId), tmdbId: { [Op.gt]: 0 } }, raw: true })
  let best: any = null
  let bestScore = 0
  for (const f of films) {
    const score = dice(f.title, title) >= 0.85 || dice(f.originalTitle || '', title) >= 0.85 ? 1 : dice(f.title, title)
    if (score >= 0.85 && score > bestScore) { best = f; bestScore = score }
  }
  if (!best) return null
  return { externalSource: 'tmdb', externalId: String(best.tmdbId), matchStatus: 'verified', matchConfidence: 0.9,
    originalTitle: best.originalTitle, year: best.year, releaseDate: best.releaseDate, posterPath: best.posterPath,
    overview: best.overview, voteAverage: best.voteAverage, genres: best.genres, extraMeta: best.extraMeta }
}

async function main() {
  const ShareItem = (db as any).models.ShareItem
  const ShareItemMap = (db as any).models.ShareItemMap
  const src = path.resolve(__dirname, 'identified', `${BATCH}.items.json`)
  const payload = JSON.parse(fs.readFileSync(src, 'utf-8'))
  const items: any[] = payload.items || []
  console.log(`批次 ${BATCH}：识别产物 ${items.length} 条${DRY ? '（dry 只验不写）' : ''}`)

  // 批次源文件（batches/batch-XXX.json）提供每条资源的 treeText/totalSize——路径回验以此为准
  const batchSrc = path.resolve(__dirname, 'batches', `${payload.batchId}.json`)
  const batchData = JSON.parse(fs.readFileSync(batchSrc, 'utf-8'))
  const resById = new Map<string, any>((batchData.resources || []).map((r: any) => [r.id, r]))
  const pathCache = new Map<string, Set<string>>()
  /** 特殊空格归一（网盘文件名常见 NBSP/U+3000 等，识别输出用普通空格） */
  const normWs = (s: string) => s.replace(/[\u00a0\u2002-\u200a\u202f\u3000]/g, ' ')
  const pathsOf = (shareId: string): Set<string> => {
    if (!pathCache.has(shareId)) {
      const res = resById.get(shareId)
      const set = new Set<string>()
      for (const line of String(res?.treeText || '').split('\n')) {
        const raw = line.replace(/^\s+$/, '')
        if (!raw.trim() || raw.trim().startsWith('...')) continue
        // 目录行带尾部斜杠（两种形态都收）；缩进按 2 空格步进逐档剥离生成候选——
        // 文件名自身可能以空格开头（如「 One Battle...」），无法从行首区分缩进与名字空格
        const body = raw.replace(/\/$/, '')
        for (let k = 0; k <= 20; k++) {
          const prefix = '  '.repeat(k)
          if (!body.startsWith(prefix)) break
          set.add(normWs(body.slice(prefix.length)).toLowerCase())
        }
      }
      pathCache.set(shareId, set)
    }
    return pathCache.get(shareId)!
  }

  const stats = { itemsCreated: 0, itemsMerged: 0, edgesCreated: 0, edgesMerged: 0,
    verified: 0, matched: 0, notFound: 0, pending: 0, droppedPaths: 0, skipped: 0 }

  for (const it of items) {
    if (!it.shareId || !it.title || !it.kind) { stats.skipped++; continue }
    const validPaths = (it.paths || []).filter((p: string) => pathsOf(it.shareId).has(normWs(String(p)).toLowerCase()))
    for (const p of it.paths || []) {
      if (!pathsOf(it.shareId).has(String(p).toLowerCase())) console.log(`  [剔除无效路径] share=${it.shareId.slice(0, 8)} path=${p}`)
    }
    stats.droppedPaths += (it.paths || []).length - validPaths.length
    const sizeHint = String(resById.get(it.shareId)?.totalSize ?? '') || undefined

    // 条目字段（规范化模型：shareId/evidence/contentConfidence 移到边表，条目只留内容本体）
    const itemBase: Record<string, any> = {
      title: String(it.title).slice(0, 200), kind: it.kind,
      seasonNumber: Number(it.seasonNumber) || 0
    }

    // 元数据优先级：agent 校验复用存量 film > agent 已核对的外部 ID > 按 kind 刮削 > 不刮削类型保持 pending
    let meta: Record<string, any> | null = null
    if (it.match?.verified) meta = await filmMetaOf(it.shareId, it.title)
    if (!meta && it.match?.source && it.match?.externalId) {
      meta = { externalSource: it.match.source, externalId: String(it.match.externalId), matchStatus: 'matched', matchConfidence: 0.85 }
    }
    if (!meta) meta = await scrape(it.kind, it.title)
    if (meta) Object.assign(itemBase, meta)
    else {
      const scrapable = ['movie', 'tv', 'game', 'book', 'comic'].includes(it.kind)
      itemBase.externalSource = 'none'
      itemBase.externalId = ''
      itemBase.matchStatus = scrapable ? 'notFound' : 'pending'
    }
    // groupKey 与后端同源计算（外部 ID 在手走 e: 键，否则 t: 规范标题键），作为条目唯一键
    itemBase.groupKey = itemGroupKey(itemBase)
    stats[itemBase.matchStatus === 'verified' ? 'verified' : itemBase.matchStatus === 'matched' ? 'matched' : itemBase.matchStatus === 'notFound' ? 'notFound' : 'pending']++

    // —— 条目 resolve-or-create（dry 用 findOne 模拟，全程零写入）——
    let itemRow: any = null
    let itemCreated = false
    if (DRY) {
      itemRow = await ShareItem.findOne({ where: { groupKey: itemBase.groupKey } })
      itemCreated = !itemRow
    } else {
      const found = await ShareItem.findOrCreate({ where: { groupKey: itemBase.groupKey }, defaults: itemBase })
      itemRow = found[0]; itemCreated = found[1]
    }

    if (itemCreated) {
      stats.itemsCreated++
      if (DRY) { stats.edgesCreated++; continue } // dry 下新条目必伴随新边，无库可查，直接计入将建
    } else {
      // 已存在条目 → 元数据合并：可空字段 null 才补；matchStatus 只升不降；matchConfidence 取高者
      const plain = itemRow.get({ plain: true })
      const patch: Record<string, any> = {}
      for (const f of FILL_IF_EMPTY_FIELDS) {
        if (itemBase[f] != null && itemBase[f] !== '' && (plain[f] == null || plain[f] === '')) patch[f] = itemBase[f]
      }
      if ((STATUS_RANK[itemBase.matchStatus] || 0) > (STATUS_RANK[plain.matchStatus] || 0)) patch.matchStatus = itemBase.matchStatus
      if (itemBase.matchConfidence != null && itemBase.matchConfidence > (plain.matchConfidence ?? -1)) patch.matchConfidence = itemBase.matchConfidence
      if (Object.keys(patch).length) {
        stats.itemsMerged++
        if (!DRY) await itemRow.update(patch)
      }
    }

    // —— 挂边 share_item_map resolve-or-create（uk: itemId+shareId）——
    const itemId = itemRow.get({ plain: true }).id as string
    const edgeBase = {
      evidence: { paths: validPaths, ...(sizeHint ? { sizeHint } : {}) },
      contentConfidence: Number(it.confidence) || 0.8
    }
    let edgeRow: any = null
    let edgeCreated = false
    if (DRY) {
      edgeRow = await ShareItemMap.findOne({ where: { itemId, shareId: it.shareId } })
      edgeCreated = !edgeRow
    } else {
      const found = await ShareItemMap.findOrCreate({ where: { itemId, shareId: it.shareId }, defaults: edgeBase })
      edgeRow = found[0]; edgeCreated = found[1]
    }
    if (edgeCreated) {
      stats.edgesCreated++
    } else {
      // 已存在边 → evidence.paths 并集（去重保序），contentConfidence 取新
      const edgePlain = edgeRow.get({ plain: true })
      const oldPaths: string[] = edgePlain.evidence?.paths || []
      const mergedPaths = [...oldPaths]
      for (const p of edgeBase.evidence.paths) if (!mergedPaths.includes(p)) mergedPaths.push(p)
      const edgePatch: Record<string, any> = {}
      if (mergedPaths.length > oldPaths.length) edgePatch.evidence = { ...(edgePlain.evidence || {}), paths: mergedPaths }
      if (edgePlain.contentConfidence !== edgeBase.contentConfidence) edgePatch.contentConfidence = edgeBase.contentConfidence
      if (Object.keys(edgePatch).length) {
        stats.edgesMerged++
        if (!DRY) await edgeRow.update(edgePatch)
      }
    }
  }

  console.log(`结果：条目 新建 ${stats.itemsCreated} / 合并 ${stats.itemsMerged}，挂边 新建 ${stats.edgesCreated} / 合并 ${stats.edgesMerged}` +
    `（verified=${stats.verified} matched=${stats.matched} notFound=${stats.notFound} pending=${stats.pending}）` +
    `剔除无效路径 ${stats.droppedPaths} 跳过 ${stats.skipped}${DRY ? '（dry 全程未写库）' : ''}`)
  await (db as any).close()
}

main().catch((e) => { console.error('ERR', e); process.exit(1) })
