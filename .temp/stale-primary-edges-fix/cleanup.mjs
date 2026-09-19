/**
 * share_film_map 存量脏主绑定边排查 + 清理
 *
 * 背景（2026-09-19）：attachShareFilms 只增不减，历史自动错配/重刮会在
 * share_film_map 残留 isPrimary=true 的旧影片边，导致 C 端「包含作品」出现
 * 多个「整部」、作品页版本错挂。代码层已在 manualBind/customBind/enrichShareLazy/
 * enrichShareNow/autoEnrichBySource 五处写 tmdbMeta 前先 detachSharePrimaryEdge；
 * 本脚本收敛存量数据。
 *
 * 清理口径：
 *   期望主绑定 film = share.tmdbMeta 有效（tmdbId>0 且非 notFound）时
 *   share_film 中 (tmdbId, mediaType, seasonNumber=0) 的行；
 *   该 share 的其余 isPrimary=1 边即脏边，删除。
 *   tmdbMeta 无效（空/notFound）但有 primary 边的 share 只报告不动（交管理员 unbind 语义处置）。
 *   删除后对受影响 film 按 refreshOnlineCount 同口径重算 onlineVersionCount。
 *
 * 默认连本地库、默认 dry-run；加 --apply 才删除。
 *
 * 本地：  node ../../../.temp/stale-primary-edges-fix/cleanup.mjs --apply
 * 线上：  node ../../../.temp/stale-primary-edges-fix/cleanup.mjs \
 *           --host 122.51.117.18 --port 23303 --user root --password '***' --database admin_project --apply
 */
import { createRequire } from 'node:module'
import process from 'node:process'

const req = createRequire(new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url))
req('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })
const mysql = req('mysql2/promise')

const argv = process.argv.slice(2)
const opt = (name) => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? undefined : argv[i + 1]
}
const APPLY = argv.includes('--apply')

const conn = await mysql.createConnection({
  host: opt('host') || process.env.DATABASE_HOST,
  port: Number(opt('port') || process.env.DATABASE_PORT || 3306),
  user: opt('user') || process.env.USER_NAME,
  password: opt('password') || process.env.DATABASE_PASSWORD,
  database: opt('database') || process.env.DATABASE_NAME,
  multipleStatements: false,
})

// ---- 1. 全量 primary 边（含 film 信息） ----
const [edges] = await conn.query(`
  SELECT m.shareId, m.filmId, f.tmdbId, f.mediaType, f.seasonNumber, f.title
  FROM share_film_map m
  JOIN share_film f ON f.id = m.filmId
  WHERE m.isPrimary = 1
`)
// ---- 2. 全量 share 主绑定期望 ----
const [shares] = await conn.query(`
  SELECT id, title, tmdbMeta FROM share WHERE deletedAt IS NULL
`)

const parseMeta = (raw) => {
  if (!raw) return null
  let v = raw
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { return null }
  }
  return v && typeof v === 'object' ? v : null
}

// 期望主绑定：shareId -> filmId（按 tmdbId+mediaType+seasonNumber=0 查 share_film）
const expectCache = new Map()
async function expectFilmId(shareId, meta) {
  if (expectCache.has(shareId)) return expectCache.get(shareId)
  let filmId = null
  if (meta && Number(meta.tmdbId) > 0 && !meta.notFound) {
    const [rows] = await conn.query(
      `SELECT id FROM share_film WHERE tmdbId = ? AND mediaType = ? AND seasonNumber = 0 AND deletedAt IS NULL LIMIT 1`,
      [Number(meta.tmdbId), String(meta.mediaType || 'movie')]
    )
    filmId = rows.length ? rows[0].id : null
  }
  expectCache.set(shareId, filmId)
  return filmId
}

// 按 share 分组 primary 边
const edgesByShare = new Map()
for (const e of edges) {
  if (!edgesByShare.has(e.shareId)) edgesByShare.set(e.shareId, [])
  edgesByShare.get(e.shareId).push(e)
}

const dirtyShares = []   // { shareId, title, keepFilmId, stale: [edge], reason }
const noBindShares = []  // tmdbMeta 无效但有 primary 边（只报告）
for (const s of shares) {
  const list = edgesByShare.get(s.id)
  if (!list) continue
  const meta = parseMeta(s.tmdbMeta)
  const keep = await expectFilmId(s.id, meta)
  if (!keep) {
    noBindShares.push({ shareId: s.id, title: s.title, primaryCount: list.length })
    continue
  }
  const stale = list.filter((e) => e.filmId !== keep)
  if (stale.length) dirtyShares.push({ shareId: s.id, title: s.title, keepFilmId: keep, stale, meta })
}

console.log(`primary 边总数: ${edges.length}；有边 share 数: ${edgesByShare.size}`)
console.log(`脏边 share 数: ${dirtyShares.length}；待删脏边数: ${dirtyShares.reduce((n, d) => n + d.stale.length, 0)}`)
for (const d of dirtyShares.slice(0, 30)) {
  console.log(`  [脏] ${d.shareId.slice(0, 8)} 「${d.title}」主绑定=${d.meta.title}(${d.meta.tmdbId}) 残留:`)
  for (const e of d.stale) console.log(`      - ${e.title} tmdbId=${e.tmdbId} season=${e.seasonNumber}`)
}
if (dirtyShares.length > 30) console.log(`  ...其余 ${dirtyShares.length - 30} 条省略`)
if (noBindShares.length) {
  console.log(`⚠️ tmdbMeta 无效但仍有 primary 边的 share ${noBindShares.length} 条（不动，需管理员解除绑定语义处置）:`)
  for (const n of noBindShares.slice(0, 10)) console.log(`  ${n.shareId.slice(0, 8)} 「${n.title}」primary=${n.primaryCount}`)
}

if (!APPLY) {
  console.log('dry-run 完成，加 --apply 执行删除')
  await conn.end()
  process.exit(0)
}

// ---- 3. 删除脏边 ----
let deleted = 0
const affectedFilmIds = new Set()
for (const d of dirtyShares) {
  for (const e of d.stale) {
    const [rs] = await conn.query(
      `DELETE FROM share_film_map WHERE shareId = ? AND filmId = ? AND isPrimary = 1`,
      [d.shareId, e.filmId]
    )
    deleted += rs.affectedRows
    affectedFilmIds.add(e.filmId)
    affectedFilmIds.add(d.keepFilmId) // keep 边也可能受计数影响，一并刷
  }
}
console.log(`已删除脏边 ${deleted} 条`)

// ---- 4. 受影响 film 重算 onlineVersionCount（与 FilmService.refreshOnlineCount 同口径：在线=未软删+status=0） ----
for (const filmId of affectedFilmIds) {
  await conn.query(
    `UPDATE share_film f SET f.onlineVersionCount = (
       SELECT COUNT(*) FROM share_film_map m
       JOIN share s ON s.id = m.shareId
       WHERE m.filmId = f.id AND s.deletedAt IS NULL AND s.status = 0
     ) WHERE f.id = ?`,
    [filmId]
  )
}
console.log(`已重算 ${affectedFilmIds.size} 个 film 的 onlineVersionCount`)

await conn.end()
