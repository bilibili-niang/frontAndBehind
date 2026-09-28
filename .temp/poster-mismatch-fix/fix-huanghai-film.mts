/**
 * 海报错挂清创 · 第二层：三级模型（share_film / share_film_map）改锚
 *
 * fix-huanghai.mts 修的是 item 层（share_item / share_item_map）与资源行 tmdbMeta；
 * works 作品页（/api/share/works/:tmdbId → workVersionsViaMap）读的是三级模型——
 * 本脚本把 film 层对齐：
 *   A. 6 条资源逐条 attachShareFilms（正规挂接入口，幂等）：
 *      - 磁力行：meta=黄海(57361)（item 层已修）→ 主绑定边
 *      - 三条标题党 QUARK：meta=各自身份不动，works=[黄海 work(evidence=原文件树路径)] → 证据边
 *      - 2 条 excel 纯边资源：meta=null，works=[黄海 work(evidence=excel 行号)]
 *   B. 旧 259882 film 行的残留边删除（审查纠正=管理员重绑语义）→ onlineCount 刷新 →
 *      无引用后硬删 film 行（黄金神威在站内已无任何真实资源）
 *   C. 核验：works/57361 应 6 版本、works/259882 应空、旧 film 行已删
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/poster-mismatch-fix/fix-huanghai-film.mts          # dry-run
 *   ../../node_modules/.bin/tsx ../../../.temp/poster-mismatch-fix/fix-huanghai-film.mts --apply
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
const { filmService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/FilmService/index.js')
const Share = (db.models as any).Share
const ShareFilm = (db.models as any).ShareFilm
const ShareFilmMap = (db.models as any).ShareFilmMap

const APPLY = process.argv.includes('--apply')
const OLD_TMDB_ID = 259882
const NEW_TMDB_ID = 57361
/** 磁力行（item 层已 manualBind → meta=黄海） */
const REBIND_SHARE_ID = 'd432e2bf86424288aec2d0ed465ae258'
/** 其余 5 条：shareId → 原 evidence 路径（workVersions 证据） */
const EVIDENCE_SHARES: Array<{ shareId: string; evidence: string }> = [
  { shareId: '21d5838f4b4f4cbbbaa6c53ec4440638', evidence: '《黄海》 1080P/黄海157分钟版 1080P.mkv' },
  { shareId: 'd9080b4f72154ce1bfcadf55e7e992a6', evidence: '《黄海》 1080P/黄海157分钟版 1080P.mkv' },
  { shareId: 'ec14787ccba7439a961b6fbe00a0cc5c', evidence: '《黄海》 1080P/' },
  { shareId: '10f9ee7f5b5c4be59a23faa4d1fe2dc5', evidence: 'excel:电影#r431' },
  { shareId: '4fde346b95e647b4be3f22e01919383c', evidence: 'excel:电影#r431' }
]

const log = (...a: unknown[]) => console.log(...a)

async function main() {
  await db.initDatabase?.()
  log(`== film 层改锚（模式=${APPLY ? 'APPLY 实写' : 'DRY-RUN'}） ==\n`)

  const oldFilm = await ShareFilm.findOne({ where: { tmdbId: OLD_TMDB_ID, deletedAt: null }, raw: true })
  log(`[old] film 行 259882: ${oldFilm ? `${oldFilm.id.slice(0, 8)} 「${oldFilm.title}」` : '不存在（已处理）'}`)
  const newFilm = await ShareFilm.findOne({ where: { tmdbId: NEW_TMDB_ID, deletedAt: null }, raw: true })
  log(`[new] film 行 57361: ${newFilm ? `${newFilm.id.slice(0, 8)} 「${newFilm.title}」` : '不存在（attach 时新建）'}`)

  const share = await Share.findByPk(REBIND_SHARE_ID, { raw: true })
  const huanghaiMeta = share?.tmdbMeta
  if (!huanghaiMeta || Number(huanghaiMeta.tmdbId) !== NEW_TMDB_ID) {
    log(`[abort] 磁力行 tmdbMeta 不是黄海(57361)——先跑 fix-huanghai.mts --apply`)
    process.exit(1)
  }

  if (!APPLY) {
    log(`\n[dry-run] 计划：`)
    log(`  A. 磁力行 attachShareFilms(meta=黄海) → 主绑定边`)
    log(`     其余 5 条 attachShareFilms(各自 meta, works=[黄海 evidence]) → 证据边`)
    log(`  B. 删 259882 film 行的 ${oldFilm ? '残留边' : '0 条边'} → 刷计数 → 无引用则硬删行`)
    log(`  C. 核验 works/57361=6 版本、259882=空`)
    return
  }

  // ---- A. 正规入口重建边 ----
  const rebindMeta = huanghaiMeta
  await filmService.attachShareFilms(REBIND_SHARE_ID, rebindMeta, [])
  log(`[A] 磁力行主绑定边 → 57361`)
  for (const { shareId, evidence } of EVIDENCE_SHARES) {
    const s = await Share.findByPk(shareId, { raw: true })
    await filmService.attachShareFilms(shareId, (s?.tmdbMeta as any) ?? null, [
      {
        title: '黄海',
        mediaType: 'movie',
        tmdbId: NEW_TMDB_ID,
        originalTitle: '황해',
        year: 2010,
        posterPath: '/1CYn8ibBTnbdNJnVNWAswQShvEJ.jpg',
        releaseDate: '2010-12-22',
        evidence
      } as any
    ])
    log(`[A] ${shareId.slice(0, 8)} 证据边 → 57361 (evidence=${evidence.slice(0, 30)})`)
  }

  // ---- B. 旧 film 行清理 ----
  if (oldFilm) {
    const oldEdges = await ShareFilmMap.findAll({ where: { filmId: oldFilm.id }, raw: true })
    log(`\n[B] 259882 film 行残留边 ${oldEdges.length} 条`)
    await ShareFilmMap.destroy({ where: { filmId: oldFilm.id } })
    await filmService.refreshOnlineCount([oldFilm.id])
    const rest = await ShareFilmMap.count({ where: { filmId: oldFilm.id } })
    if (rest === 0) {
      await ShareFilm.destroy({ where: { id: oldFilm.id }, force: true })
      log(`[B] 259882 film 行已无引用，硬删（快照含行数据）`)
    }
  }
  await filmService.refreshOnlineCount(
    (await ShareFilm.findAll({ where: { tmdbId: NEW_TMDB_ID }, raw: true })).map((f: any) => f.id)
  )

  // 快照（回滚依据：旧 film 行 + 边）
  fs.writeFileSync(
    path.join(__dirname, `fix-film-log-${Date.now()}.json`),
    JSON.stringify({ at: new Date().toISOString(), oldFilm, note: '旧边已在 fix-huanghai.mts dry-run 输出与 readme 记录' }, null, 2),
    'utf-8'
  )

  // ---- C. 核验 ----
  log('\n== 核验 ==')
  const newEdges = await ShareFilmMap.count({
    where: { filmId: (await ShareFilm.findOne({ where: { tmdbId: NEW_TMDB_ID }, raw: true })).id }
  })
  log(`57361 film 边数: ${newEdges}${newEdges === 6 ? ' ✓' : ' ✗（期望 6）'}`)
  const remainOldEdges = oldFilm ? await ShareFilmMap.count({ where: { filmId: oldFilm.id } }) : 0
  const oldRowGone = !(await ShareFilm.findOne({ where: { tmdbId: OLD_TMDB_ID, deletedAt: null }, raw: true }))
  log(`259882: 边=${remainOldEdges} 行=${oldRowGone ? '已删 ✓' : '仍存在 ✗'}`)

  await db.close?.()
  process.exit(0)
}

main().catch(e => {
  console.error('[fatal]', e)
  process.exit(1)
})
