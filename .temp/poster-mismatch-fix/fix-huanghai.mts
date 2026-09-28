/**
 * 海报错挂清创 · 「黄海」条目改锚脚本（.temp/poster-mismatch-fix/）
 *
 * 背景（0928~0929 排查，见同目录 readme）：
 *   share_item 条目 e:tmdb:259882（title=黄海）的 TMDB 锚被 enrichByTitle 的
 *   popularity 对决错绑到《黄金神威：北海道刺青囚人争奪編》(tv 2024)——海报/简介/年份全错；
 *   同片又裂出 t:黄海:movie:0 兜底条目（2 条边）。
 *
 * 动作（分类处置，不写裸 SQL）：
 *   A. 磁力行（tmdbMeta=黄金神威，身份本身错绑）：metaMatchService.manualBind(黄海ID, movie,
 *      tmdb, { purgeForeignWorks: true })——重写 tmdbMeta/manualMatch=true/标题 → 失效 q:黄海 缓存
 *      → 主绑定挂 e:tmdb:57361:0（新建时自动收编 t:黄海 别名条目）→ purge 摘旧边
 *   B. 标题党/纯边资源（share 行 tmdbMeta 是各自正确身份，仅作品证据边挂错条目）：只把
 *      share_item_map.itemId 改挂到黄海条目——资源身份与主绑定条目不动（架构语义：边=内容事实）
 *   C. 旧条目（e:tmdb:259882 / t:黄海:movie:0）边清空后硬删；q:黄海 缓存 invalidate 兜底
 *
 * 回滚：fix-log-<ts>.json 记录执行前快照（share 行 tmdbMeta/title/manualMatch + 全部边）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/poster-mismatch-fix/fix-huanghai.mts          # dry-run
 *   ../../node_modules/.bin/tsx ../../../.temp/poster-mismatch-fix/fix-huanghai.mts --apply  # 执行
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { metaMatchService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaMatchService/index.js')
const { metaCacheService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaCacheService.js')
const ShareItem = (db.models as any).ShareItem
const ShareItemMap = (db.models as any).ShareItemMap
const Share = (db.models as any).Share
const TmdbMetaCache = (db.models as any).TmdbMetaCache

const APPLY = process.argv.includes('--apply')
const OLD_ITEM_KEYS = ['e:tmdb:259882:0', 't:黄海:movie:0']
/** 磁力行（唯一身份错绑的 shareId，0923 错配源头） */
const REBIND_SHARE_ID = 'd432e2bf86424288aec2d0ed465ae258'

const log = (...a: unknown[]) => console.log(...a)

async function main() {
  await db.initDatabase?.()
  log(`== 海报错挂清创（模式=${APPLY ? 'APPLY 实写' : 'DRY-RUN'}） ==\n`)

  // ---- 1. 回源搜索并自动挑选黄海 ----
  const { getMetaProvider } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider/index.js')
  const provider = getMetaProvider('tmdb')
  const res = await provider.search('黄海', 'movie', 1)
  const hits = res.results.filter(
    (r: any) =>
      r.mediaType === 'movie' &&
      (r.title === '黄海' ||
        String(r.originalTitle || '') === '황해' ||
        String(r.originalTitle || '').toLowerCase().includes('yellow sea'))
  )
  if (hits.length === 0) {
    log('[abort] 候选中没有「黄海」(황해/The Yellow Sea)，需人工在管理端手动匹配，脚本不动数据')
    process.exit(1)
  }
  const target = hits.length > 1 ? hits.find((h: any) => h.year === 2010) ?? hits[0] : hits[0]
  const newGroupKey = `e:tmdb:${target.externalId}:0`
  log(`[pick] 目标锚点: id=${target.externalId} ${target.title}(${target.year}) orig=${target.originalTitle} → ${newGroupKey}\n`)

  // ---- 2. 收集旧条目与全部边 ----
  const oldItems = await ShareItem.findAll({ where: { groupKey: OLD_ITEM_KEYS }, raw: true })
  if (oldItems.length === 0) {
    log('[exit] 旧条目已不存在（可能已清创过），无需处理')
    return
  }
  const snapshot: any = { at: new Date().toISOString(), target, edges: [] }
  const edgeRows: any[] = []
  for (const it of oldItems) {
    const edges = await ShareItemMap.findAll({ where: { itemId: it.id }, raw: true })
    log(`[edges] 条目 ${it.groupKey} (${it.title}) 下 ${edges.length} 条边:`)
    for (const e of edges) {
      const s = await Share.findByPk(e.shareId, { raw: true })
      edgeRows.push(e)
      snapshot.edges.push({
        edgeId: e.id, itemId: e.itemId, shareId: e.shareId,
        evidence: e.evidence ?? null,
        shareTitle: s?.title, platform: s?.platform, manualMatch: s?.manualMatch,
        tmdbMetaTitle: (s?.tmdbMeta as any)?.title ?? null,
        tmdbMeta: s?.tmdbMeta ?? null
      })
      log(`  - share=${e.shareId.slice(0, 8)} 「${s?.title}」 ${s?.platform} meta=${(s?.tmdbMeta as any)?.title ?? 'null'} evidence=${JSON.stringify(e.evidence)?.slice(0, 60)}`)
    }
  }
  const rebindRow = edgeRows.find(e => e.shareId === REBIND_SHARE_ID)
  if (!rebindRow) log(`\n[warn] 磁力行 ${REBIND_SHARE_ID.slice(0, 8)} 不在旧条目边中（可能已处理过），本轮只做挪边+清理`)

  if (!APPLY) {
    log(`\n[dry-run] 计划：`)
    log(`  A. manualBind 磁力行 → id=${target.externalId}（tmdbMeta/title 重写 + purge 旧边 + 失效 q:黄海 缓存）`)
    log(`  B. 其余 ${edgeRows.length - (rebindRow ? 1 : 0)} 条证据边原地改挂 ${newGroupKey}（share 行不动）`)
    log(`  C. 旧条目边清空后硬删；q:黄海 缓存 invalidate 兜底`)
    log(`[dry-run] 确认无误后加 --apply 执行。`)
    return
  }

  // ---- 3. 快照落盘（回滚依据） ----
  const snapPath = path.join(__dirname, `fix-log-${Date.now()}.json`)
  fs.writeFileSync(snapPath, JSON.stringify(snapshot, null, 2), 'utf-8')
  log(`\n[snapshot] 执行前快照 → ${path.basename(snapPath)}`)

  // ---- 4A. 磁力行改锚（身份修复） ----
  if (rebindRow) {
    const meta = await metaMatchService.manualBind(REBIND_SHARE_ID, Number(target.externalId), 'movie', 'tmdb', {
      purgeForeignWorks: true
    })
    log(`[A bind] ${REBIND_SHARE_ID.slice(0, 8)} → ${meta.title}(${meta.year}) id=${meta.tmdbId} manualMatch=true`)
  }

  // ---- 4B. 黄海条目定位（4A 已 create/复用）+ 其余证据边改挂 ----
  const newItem = await ShareItem.findOne({ where: { groupKey: newGroupKey }, raw: true })
  if (!newItem) {
    log('[fatal] 新条目不存在，中止（不应发生：4A 已挂主绑定）')
    process.exit(1)
  }
  const moved = edgeRows.filter(e => e.shareId !== REBIND_SHARE_ID)
  for (const e of moved) {
    // uk(itemId,shareId) 防撞：已有同资源对新条目的边则并 evidence 删旧边，否则直接改挂
    const dup = await ShareItemMap.findOne({ where: { itemId: newItem.id, shareId: e.shareId }, raw: true })
    if (dup) {
      log(`[B skip] ${e.shareId.slice(0, 8)} 已有新条目边，仅删旧边`)
      await ShareItemMap.destroy({ where: { id: e.id } })
      continue
    }
    await ShareItemMap.update({ itemId: newItem.id }, { where: { id: e.id } })
    log(`[B move] ${e.shareId.slice(0, 8)} 证据边 → ${newGroupKey}`)
  }

  // ---- 4C. 旧条目清理 + 缓存兜底 ----
  for (const it of oldItems) {
    const rest = await ShareItemMap.count({ where: { itemId: it.id } })
    if (rest === 0) {
      await ShareItem.destroy({ where: { id: it.id } })
      log(`[C clean] 旧条目 ${it.groupKey} 已空，硬删`)
    } else {
      log(`[C warn] 旧条目 ${it.groupKey} 仍有 ${rest} 条边，保留待查`)
    }
  }
  await metaCacheService.invalidate('tmdb', '黄海')
  log('[C cache] q:黄海 缓存已 invalidate')

  // ---- 5. 核验 ----
  log('\n== 核验 ==')
  const remainOld = await ShareItem.findAll({ where: { groupKey: OLD_ITEM_KEYS }, raw: true })
  log(`旧条目残留: ${remainOld.length === 0 ? '无 ✓' : '✗ ' + remainOld.map(r => r.groupKey).join(',')}`)
  const edgeCount = await ShareItemMap.count({ where: { itemId: newItem.id } })
  log(`新条目 ${newGroupKey} 「${newItem.title}」poster=${newItem.posterPath} 边数=${edgeCount}${edgeCount === edgeRows.length ? ' ✓' : ` ✗（期望 ${edgeRows.length}）`}`)
  const staleCache = await TmdbMetaCache.findAll({ where: { cacheKey: 'q:黄海' }, raw: true })
  log(`q:黄海 缓存残留: ${staleCache.length === 0 ? '无 ✓' : '✗'}`)
  const s = await Share.findByPk(REBIND_SHARE_ID, { raw: true })
  log(`磁力行现状: title=「${s?.title}」meta=「${(s?.tmdbMeta as any)?.title}」id=${(s?.tmdbMeta as any)?.tmdbId} manual=${s?.manualMatch}`)

  await db.close?.()
  process.exit(0)
}

main().catch(e => {
  console.error('[fatal]', e)
  process.exit(1)
})
