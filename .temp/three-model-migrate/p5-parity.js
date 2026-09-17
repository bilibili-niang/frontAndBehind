/**
 * P5-8.7 自测验证：比对 aiReviewResult.works（消费方期望）vs share_film/share_film_map（事实源）
 *
 * 目标（.docs/09-17/P5匹配管线直写film-map与worksJSON瘦身.md §6.2）：
 *   1. 主绑定覆盖：有 tmdbMeta 的 share 应在 share_film_map 有 isPrimary=true 边
 *   2. 主绑定一致：map.isPrimary=true 边对应 film.tmdbId 应等于 share.tmdbMeta.tmdbId
 *   3. works 覆盖：有 aiReviewResult.works 的 share 应在 share_film_map 有对应边
 *   4. onlineVersionCount 一致：film.onlineVersionCount = 在线 map 边数
 *
 * 用法：
 *   node p5-parity.js                            # 用本地下方默认配置
 *   node p5-parity.js --host 122.51.117.18 --port 23303 --user root --password *** --database admin_project
 *   node p5-parity.js --limit 500                # 只抽样前 500 条 share（开发自测）
 *   node p5-parity.js --json > parity-report.json # 只输出 JSON 报告
 *   node p5-parity.js --expect-after              # 8.2~8.6 完成后期望覆盖率 = 100%（默认更宽松,适配观察期）
 *
 * 输出：stdout（人读）+ 可选 JSON 报告文件
 * 退出码：覆盖率 < 阈值时返回 1，便于 CI 拦截
 */

const fs = require('fs')
const path = require('path')
const mysql = require('R:/frontAndBehind/backend/node_modules/mysql2/promise')

// ============== CLI 参数 ==============
function parseArgs(argv) {
  const args = {
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '123456',
    database: 'admin_project',
    limit: 0,
    json: false,
    expectAfter: false,
    output: ''
  }
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--host') args.host = argv[++i]
    else if (a === '--port') args.port = Number(argv[++i])
    else if (a === '--user') args.user = argv[++i]
    else if (a === '--password') args.password = argv[++i]
    else if (a === '--database') args.database = argv[++i]
    else if (a === '--limit') args.limit = Number(argv[++i])
    else if (a === '--json') args.json = true
    else if (a === '--expect-after') args.expectAfter = true
    else if (a === '--output') args.output = argv[++i]
    else throw new Error(`未知参数: ${a}`)
  }
  return args
}

// ============== 阈值（双轨） ==============
// 默认：观察期阈值（兼容 8.2~8.6 部署前的过渡态，允许部分覆盖率不足）
// --expect-after：8.2~8.6 全部完成且跑过一段时间后的期望值（覆盖率必须近 100%）
const THRESHOLDS = {
  default: { primaryCoverage: 0.95, worksCoverage: 0.95, onlineCountMatch: 0.99, primaryFilmMatch: 0.99 },
  after:   { primaryCoverage: 0.999, worksCoverage: 0.99, onlineCountMatch: 0.999, primaryFilmMatch: 0.999 }
}

// ============== 数据加载 ==============
async function loadShares(conn, limit) {
  const sql = `
    SELECT id, title, status, deletedAt,
           tmdbMeta, aiReviewResult
    FROM share
    WHERE (tmdbMeta IS NOT NULL AND JSON_EXTRACT(tmdbMeta, '$.tmdbId') > 0)
       OR (aiReviewResult IS NOT NULL AND JSON_LENGTH(JSON_EXTRACT(aiReviewResult, '$.works')) > 0)
    ORDER BY createdAt DESC
    ${limit > 0 ? `LIMIT ${limit}` : ''}`
  const [rows] = await conn.query(sql)
  return rows
}

async function loadFilmMapsByShareId(conn, shareIds) {
  if (!shareIds.length) return new Map()
  const [rows] = await conn.query(
    `SELECT shareId, filmId, isPrimary FROM share_film_map WHERE shareId IN (?)`,
    [shareIds]
  )
  const map = new Map()
  for (const r of rows) {
    if (!map.has(r.shareId)) map.set(r.shareId, [])
    map.get(r.shareId).push(r)
  }
  return map
}

async function loadFilms(conn, filmIds) {
  if (!filmIds.length) return new Map()
  const [rows] = await conn.query(
    `SELECT id, tmdbId, mediaType, seasonNumber, onlineVersionCount FROM share_film WHERE id IN (?)`,
    [filmIds]
  )
  const map = new Map()
  for (const r of rows) map.set(r.id, r)
  return map
}

async function loadOnlineCountActual(conn) {
  // film.onlineVersionCount 真实值 = 在线 share 边数
  const [rows] = await conn.query(`
    SELECT f.id AS filmId, COUNT(DISTINCT m.shareId) AS actual
    FROM share_film f
    JOIN share_film_map m ON m.filmId = f.id
    JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL AND s.status = 0
    GROUP BY f.id`)
  const map = new Map()
  for (const r of rows) map.set(r.filmId, Number(r.actual))
  return map
}

// ============== 检查 ==============
function parseMeta(raw) {
  if (!raw) return null
  if (typeof raw === 'object') return raw
  try { return JSON.parse(raw) } catch { return null }
}

function parseReview(raw) {
  const meta = parseMeta(raw)
  if (!meta || !Array.isArray(meta.works)) return []
  return meta.works
}

function makeSample(s) { return { shareId: s.id, title: String(s.title || '').slice(0, 60) } }

async function run(args) {
  const conn = await mysql.createConnection({
    host: args.host, port: args.port, user: args.user,
    password: args.password, database: args.database,
    multipleStatements: false
  })

  console.log(`连接 ${args.host}:${args.port}/${args.database}`)

  const shares = await loadShares(conn, args.limit)
  console.log(`加载 share（带 tmdbMeta 或 works）: ${shares.length} 条${args.limit > 0 ? ` (limit=${args.limit})` : ''}`)

  const shareIds = shares.map((s) => s.id)
  const mapsByShare = await loadFilmMapsByShareId(conn, shareIds)
  const filmIdsSet = new Set()
  for (const edges of mapsByShare.values()) for (const e of edges) filmIdsSet.add(e.filmId)
  const filmsById = await loadFilms(conn, [...filmIdsSet])
  const onlineActual = await loadOnlineCountActual(conn)

  // ============ 检查 1：主绑定覆盖 ============
  // 期望：有 tmdbMeta 且 tmdbId>0 的 share，应在 share_film_map 有 isPrimary=true 边
  const c1 = { checked: 0, passed: 0, failed: [], description: '主绑定覆盖' }
  for (const s of shares) {
    const meta = parseMeta(s.tmdbMeta)
    if (!meta || !(Number(meta.tmdbId) > 0)) continue
    c1.checked++
    const edges = mapsByShare.get(s.id) || []
    const hasPrimary = edges.some((e) => e.isPrimary)
    if (hasPrimary) c1.passed++
    else if (c1.failed.length < 10) c1.failed.push({ ...makeSample(s), reason: '缺 isPrimary=true 边' })
  }

  // ============ 检查 2：主绑定 film 一致 ============
  // 期望：isPrimary=true 边对应的 film.tmdbId == share.tmdbMeta.tmdbId
  const c2 = { checked: 0, passed: 0, failed: [], description: '主绑定 film.tmdbId 一致' }
  for (const s of shares) {
    const meta = parseMeta(s.tmdbMeta)
    if (!meta || !(Number(meta.tmdbId) > 0)) continue
    const edges = mapsByShare.get(s.id) || []
    const primaryEdge = edges.find((e) => e.isPrimary)
    if (!primaryEdge) continue // C1 已报告
    c2.checked++
    const film = filmsById.get(primaryEdge.filmId)
    if (!film) {
      if (c2.failed.length < 10) c2.failed.push({ ...makeSample(s), reason: '边引用 film 不存在' })
      continue
    }
    if (Number(film.tmdbId) === Number(meta.tmdbId) && film.mediaType === (meta.mediaType || 'movie')) {
      c2.passed++
    } else {
      if (c2.failed.length < 10) c2.failed.push({
        ...makeSample(s),
        reason: `meta.tmdbId=${meta.tmdbId}/${meta.mediaType} 但 film.tmdbId=${film.tmdbId}/${film.mediaType}`
      })
    }
  }

  // ============ 检查 3：works 覆盖 ============
  // 期望：aiReviewResult.works[i].tmdbId>0 的项，应在 share_film_map 有对应 filmId 边（isPrimary=true 或 false 均可）
  const c3 = { checked: 0, passed: 0, failed: [], description: 'works 项覆盖' }
  for (const s of shares) {
    const works = parseReview(s.aiReviewResult)
    if (!works.length) continue
    const edges = mapsByShare.get(s.id) || []
    const edgeFilmIds = new Set(edges.map((e) => e.filmId))
    for (const w of works) {
      if (!(Number(w.tmdbId) > 0)) continue
      c3.checked++
      // 通过 (tmdbId, mediaType, seasonNumber) 在 filmsById 找 filmId
      const targetMediaType = w.mediaType || 'movie'
      const targetSeason = Number(w.seasonNumber) > 0 ? Number(w.seasonNumber) : 0
      const film = [...filmsById.values()].find(
        (f) => Number(f.tmdbId) === Number(w.tmdbId) && f.mediaType === targetMediaType && Number(f.seasonNumber) === targetSeason
      )
      if (film && edgeFilmIds.has(film.id)) {
        c3.passed++
      } else if (c3.failed.length < 10) {
        c3.failed.push({
          ...makeSample(s),
          reason: film ? `works.tmdbId=${w.tmdbId}/${targetMediaType}/S${targetSeason} film 未挂边` : `works.tmdbId=${w.tmdbId}/${targetMediaType}/S${targetSeason} film 不存在`
        })
      }
    }
  }

  // ============ 检查 4：onlineVersionCount 一致 ============
  const c4 = { checked: 0, passed: 0, failed: [], description: 'film.onlineVersionCount 一致' }
  for (const f of filmsById.values()) {
    c4.checked++
    const expected = Number(f.onlineVersionCount)
    const actual = onlineActual.get(f.id) ?? 0
    if (expected === actual) c4.passed++
    else if (c4.failed.length < 10) {
      c4.failed.push({ filmId: f.id, title: `tmdbId=${f.tmdbId}/${f.mediaType}/S${f.seasonNumber}`, reason: `期望 ${expected} 实际 ${actual}` })
    }
  }

  // ============ 汇总 ============
  const thresholds = args.expectAfter ? THRESHOLDS.after : THRESHOLDS.default
  const coverage = (c) => c.checked === 0 ? 1 : c.passed / c.checked
  const checks = [
    { ...c1, coverage: coverage(c1), threshold: thresholds.primaryCoverage },
    { ...c2, coverage: coverage(c2), threshold: thresholds.primaryFilmMatch },
    { ...c3, coverage: coverage(c3), threshold: thresholds.worksCoverage },
    { ...c4, coverage: coverage(c4), threshold: thresholds.onlineCountMatch }
  ]

  const allPass = checks.every((c) => c.coverage >= c.threshold)

  const report = {
    timestamp: new Date().toISOString(),
    db: { host: args.host, port: args.port, database: args.database },
    sampleLimit: args.limit,
    expectAfter: args.expectAfter,
    summary: {
      primaryCoverage: coverage(c1),
      primaryFilmMatch: coverage(c2),
      worksCoverage: coverage(c3),
      onlineCountMatch: coverage(c4),
      allPass
    },
    checks
  }

  if (!args.json) {
    console.log('\n========== P5 Parity 报告 ==========')
    console.log(`模式: ${args.expectAfter ? '8.2~8.6 已完成(严格阈值)' : '观察期(宽松阈值)'}`)
    console.log(`样本: ${shares.length} 条 share`)
    for (const c of checks) {
      const pct = (c.coverage * 100).toFixed(2)
      const thr = (c.threshold * 100).toFixed(2)
      const ok = c.coverage >= c.threshold ? '✅' : '❌'
      console.log(`${ok} ${c.description}: ${c.passed}/${c.checked} = ${pct}% (阈值 ${thr}%)`)
    }
    console.log('\n========== 差异样本 ==========')
    for (const c of checks) {
      if (c.failed.length) {
        console.log(`\n[${c.description}] ${c.failed.length}+ 失败样本：`)
        for (const f of c.failed) console.log(`  ${JSON.stringify(f)}`)
      }
    }
    console.log(`\n${allPass ? '✅ 全部通过' : '❌ 部分不通过（看上面差异样本）'}`)
  }

  if (args.output) {
    fs.writeFileSync(args.output, JSON.stringify(report, null, 2))
    if (!args.json) console.log(`\nJSON 报告已写: ${args.output}`)
  }

  await conn.end()
  process.exit(allPass ? 0 : 1)
}

parseArgs(process.argv).then(run).catch((e) => { console.error('ERROR:', e.message); process.exit(1) })
