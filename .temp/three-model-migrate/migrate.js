// P0-3 影子迁移：share.tmdbMeta + aiReviewResult.works → share_film + share_film_map
// 需求：.docs/09-16/资源影片作品三级模型需求.md §8 P0；部署清单：.docs/09-17/P4远程库部署清单.md §3
// 幂等方式：全量重灌（TRUNCATE 三表后重建）；增量场景由 P1 双写接管
// 语义约定：
//   seasonNumber 0 = 无季概念（movie/game/tv 整剧条目）；tv 逐季 1..n
//   tmdbId 负数 = 站内伪影片（works tid=0 的内容，全局递减，永不与真实 TMDB id 冲突）
//   主绑定边 isPrimary=true（每 share 至多一条）；与 works 同 film 时合并为一条
//   元数据冲突策略：先到先写，后到的只补 null 字段（不覆盖非空）
// 用法：
//   node migrate.js                          # 默认本地库
//   node migrate.js --host 122.51.117.18 --port 23303 --user root --password *** --database admin_project
const mysql = require("R:/frontAndBehind/backend/node_modules/mysql2/promise")
const { v4: uuidv4 } = require("R:/frontAndBehind/backend/node_modules/uuid")

function parseArgs(argv) {
  const args = { host: "127.0.0.1", port: 3306, user: "root", password: "123456", database: "admin_project" }
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--host") args.host = argv[++i]
    else if (a === "--port") args.port = Number(argv[++i])
    else if (a === "--user") args.user = argv[++i]
    else if (a === "--password") args.password = argv[++i]
    else if (a === "--database") args.database = argv[++i]
    else throw new Error(`未知参数: ${a}`)
  }
  return args
}

const BATCH = 200

async function main() {
  const db = parseArgs(process.argv)
  const c = await mysql.createConnection({ ...db, multipleStatements: false })
  console.log(`连接库 ${db.host}:${db.port}/${db.database}`)

  // 1. 清空三表（全量重灌）
  await c.query('SET FOREIGN_KEY_CHECKS=0')
  await c.query('TRUNCATE TABLE share_film_map')
  await c.query('TRUNCATE TABLE share_film')
  await c.query('TRUNCATE TABLE share_series')
  await c.query('SET FOREIGN_KEY_CHECKS=1')
  console.log('已清空 share_series / share_film / share_film_map')

  // 2. 全表扫描
  const filmCache = new Map() // 'tid:mt:sn' -> { id, row }
  let pseudoId = 0 // 递减伪 id
  const stats = { shareTotal: 0, filmInserted: 0, mapInserted: 0, primaryEdges: 0, metaSkipped: 0, worksZeroTid: 0, metaFilledLater: 0 }

  const toFilmRow = (item) => {
    // item: { tmdbId, mediaType, seasonNumber, title, 元数据... }
    const key = `${item.tmdbId}:${item.mediaType}:${item.seasonNumber}`
    const cached = filmCache.get(key)
    if (cached) {
      // 补 null 字段（不覆盖非空）
      const fills = {}
      for (const f of ['title', 'originalTitle', 'releaseDate', 'year', 'posterPath', 'backdropPath', 'overview', 'voteAverage', 'genres']) {
        if ((cached.row[f] === null || cached.row[f] === undefined) && item[f] !== null && item[f] !== undefined) {
          cached.row[f] = item[f]
          fills[f] = item[f]
        }
      }
      if (Object.keys(fills).length) {
        stats.metaFilledLater += 1
        c.query('UPDATE share_film SET ' + Object.keys(fills).map(f => `\`${f}\` = ?`).join(', ') + ' WHERE id = ?',
          [...Object.values(fills), cached.id]).catch(() => {})
      }
      return cached.id
    }
    const id = uuidv4().replace(/-/g, '')
    const row = {
      id, seriesId: null,
      tmdbId: item.tmdbId, mediaType: item.mediaType, seasonNumber: item.seasonNumber,
      title: item.title, originalTitle: item.originalTitle ?? null,
      releaseDate: item.releaseDate ?? null, year: item.year ?? null,
      posterPath: item.posterPath ?? null, backdropPath: item.backdropPath ?? null,
      overview: item.overview ?? null, voteAverage: item.voteAverage ?? null,
      genres: item.genres ?? null, onlineVersionCount: 0,
      createdAt: new Date(), updatedAt: new Date(),
      source: item.source ?? 'tmdb'
    }
    filmCache.set(key, { id, row })
    stats.filmInserted += 1
    return { __insert: row }
  }

  const pendingFilms = []
  const pendingMaps = []
  const flush = async () => {
    if (pendingFilms.length) {
      const cols = Object.keys(pendingFilms[0])
      const ph = pendingFilms.map(() => `(${cols.map(() => '?').join(',')})`).join(',')
      await c.query(`INSERT INTO share_film (${cols.map(x => `\`${x}\``).join(',')}) VALUES ${ph}`,
        pendingFilms.flatMap(r => cols.map(k => (k === 'genres' && r[k] !== null) ? JSON.stringify(r[k]) : r[k])))
      pendingFilms.length = 0
    }
    if (pendingMaps.length) {
      const cols = Object.keys(pendingMaps[0])
      const ph = pendingMaps.map(() => `(${cols.map(() => '?').join(',')})`).join(',')
      await c.query(`INSERT INTO share_film_map (${cols.map(x => `\`${x}\``).join(',')}) VALUES ${ph}`,
        pendingMaps.flatMap(r => cols.map(k => (k === 'evidence' && r[k] !== null) ? JSON.stringify(r[k]) : r[k])))
      pendingMaps.length = 0
    }
  }

  // 先落 film 再落 map（flush 时 films 在前 ✓）
  const addFilm = (item) => {
    const result = toFilmRow(item)
    if (result && result.__insert) {
      pendingFilms.push(result.__insert)
      return result.__insert.id
    }
    return result
  }

  let cursor = ''
  while (true) {
    const [rows] = cursor
      ? await c.query(`SELECT id, title, tmdbMeta, aiReviewResult FROM share WHERE id > ? ORDER BY id LIMIT ${BATCH}`, [cursor])
      : await c.query(`SELECT id, title, tmdbMeta, aiReviewResult FROM share ORDER BY id LIMIT ${BATCH}`)
    if (!rows.length) break
    for (const share of rows) {
      stats.shareTotal += 1
      const meta = typeof share.tmdbMeta === 'string' ? JSON.parse(share.tmdbMeta) : share.tmdbMeta
      const review = typeof share.aiReviewResult === 'string' ? JSON.parse(share.aiReviewResult) : share.aiReviewResult
      const works = Array.isArray(review?.works) ? review.works : []
      const edgeFilms = new Map() // filmId -> map 行

      // ① 主绑定（tmdbId>0 且非 notFound）
      if (meta && Number(meta.tmdbId) > 0 && !meta.notFound) {
        const season = 0 // 主绑定一律「整剧/整部」行
        const filmId = addFilm({
          tmdbId: Number(meta.tmdbId), mediaType: meta.mediaType || 'movie', seasonNumber: season,
          title: meta.title, originalTitle: meta.originalTitle, releaseDate: meta.releaseDate,
          year: meta.year, posterPath: meta.posterPath, backdropPath: meta.backdropPath,
          overview: meta.overview, voteAverage: meta.voteAverage, genres: meta.genres,
          source: meta.source || 'tmdb'
        })
        edgeFilms.set(filmId, { id: uuidv4().replace(/-/g, ''), shareId: share.id, filmId, isPrimary: true, evidence: null, createdAt: new Date() })
      } else if (meta && (meta.notFound || Number(meta.tmdbId) === 0)) {
        stats.metaSkipped += 1
      }

      // ② works 项
      for (const w of works) {
        if (!w || !w.title) continue
        let tid = Number(w.tmdbId) || 0
        if (tid <= 0) {
          // D4：tid=0 内容也入表，用负数伪 id 保持独立
          pseudoId -= 1
          tid = pseudoId
          stats.worksZeroTid += 1
        }
        const filmId = addFilm({
          tmdbId: tid,
          mediaType: w.mediaType === 'tv' ? 'tv' : (w.mediaType === 'game' ? 'game' : 'movie'),
          seasonNumber: Number(w.seasonNumber) > 0 ? Number(w.seasonNumber) : 0,
          title: w.title, originalTitle: w.originalTitle ?? null, releaseDate: w.releaseDate ?? null,
          year: w.year ?? null, posterPath: w.posterPath ?? null, backdropPath: w.backdropPath ?? null,
          overview: w.overview ?? null, voteAverage: w.voteAverage ?? null,
          genres: Array.isArray(w.genres) ? w.genres : null, source: w.source || 'tmdb'
        })
        const existing = edgeFilms.get(filmId)
        const evidence = w.evidence ? { paths: [String(w.evidence)] } : null
        if (existing) {
          // 与主绑定同 film：合一条边（保 isPrimary，evidence 取 works 的）
          existing.evidence = evidence
        } else {
          edgeFilms.set(filmId, { id: uuidv4().replace(/-/g, ''), shareId: share.id, filmId, isPrimary: false, evidence, createdAt: new Date() })
        }
      }

      for (const edge of edgeFilms.values()) {
        if (edge.isPrimary) stats.primaryEdges += 1
        pendingMaps.push(edge)
        stats.mapInserted += 1
      }
    }
    cursor = rows[rows.length - 1].id
    await flush()
    if (rows.length < BATCH) break
  }
  await flush()

  // 3. onlineVersionCount 冗余统计（在线 share 的边数）
  await c.query(`UPDATE share_film f SET onlineVersionCount = (
    SELECT COUNT(*) FROM share_film_map m JOIN share s ON s.id = m.shareId
    WHERE m.filmId = f.id AND s.deletedAt IS NULL AND s.status = 0)`)

  // 4. 对账
  const [[{ n: filmN }]] = await c.query('SELECT COUNT(*) n FROM share_film')
  const [[{ n: mapN }]] = await c.query('SELECT COUNT(*) n FROM share_film_map')
  const [[{ n: shareWithEdge }]] = await c.query('SELECT COUNT(DISTINCT shareId) n FROM share_film_map')
  console.log('\n=== 迁移结果 ===')
  console.log(`share 处理: ${stats.shareTotal}`)
  console.log(`film 行: ${filmN}（新建 ${stats.filmInserted}，其中伪影片(tid<0) ${-pseudoId}）`)
  console.log(`map 边: ${mapN}（主绑定边 ${stats.primaryEdges}；主绑定不可建 ${stats.metaSkipped}）`)
  console.log(`有边的 share: ${shareWithEdge} / ${stats.shareTotal}`)

  // 新旧口径对比：旧 = tmdbMeta.tmdbId 聚合版本数；新 = map 按 film.tmdbId 聚合（season 维度折叠）
  const [oldAgg] = await c.query(`
    SELECT tmdbMeta->>'$.tmdbId' tid, COUNT(*) versions FROM share
    WHERE deletedAt IS NULL AND status=0 AND tmdbMeta IS NOT NULL AND tmdbMeta->>'$.tmdbId' > 0
    GROUP BY tid ORDER BY versions DESC LIMIT 5`)
  const [newAgg] = await c.query(`
    SELECT f.tmdbId tid, COUNT(DISTINCT m.shareId) versions FROM share_film f
    JOIN share_film_map m ON m.filmId = f.id
    JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL AND s.status = 0
    WHERE f.tmdbId > 0 GROUP BY f.tmdbId ORDER BY versions DESC LIMIT 5`)
  console.log('\n旧口径 TOP5（tmdbMeta 聚合）:', oldAgg.map(r => `${r.tid}:${r.versions}`).join(' '))
  console.log('新口径 TOP5（map 聚合）  :', newAgg.map(r => `${r.tid}:${r.versions}`).join(' '))

  await c.end()
  console.log('\n✅ 迁移完成')
}

main().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
