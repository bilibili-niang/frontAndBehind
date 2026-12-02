/**
 * 批量重审远程库中「未识别」的 share：本地 LLM + 新 prompt 识别 → TMDB 富化 → 逐条写回远程库
 *
 * 安全边界（必读）：
 *   1. 读写 share/share_item/share_item_map 用独立 mysql2 直连生产库（.env.development 连接参数），
 *      绝不让 sequelize.initDatabase() 指向生产库——它会 sequelize.sync() + 清理未注册表 + 灌基础数据。
 *   2. initDatabase() 连本地库（.env），只为 LLM provider 配置 / metaCache / tmdbMetaService 缓存服务。
 *   3. 筛选范围：passed + suspicious、engine != manual-ai、works 含 notFound=true 或 confidence<=0.5。
 *      排除 offline_illegal（已下架违法）与 manual-ai（人工结论）。可用 --status 覆盖。
 *   4. 写回只动 aiReviewResult.works（把新识别成功的 work 并入，保留其余字段）+ share_item/map 边表；
 *      不动 aiReviewStatus / status / tmdbMeta / 人工字段。
 *   5. 每条识别后立刻写库 + 落进度文件（JSONL），中断后重跑自动跳过已完成 id。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --dry-run --limit=3
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --force --limit=3
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --force
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { readFileSync, appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { initDatabase } from '../../backend/apps/crossPlatformBackend/src/utils/database-check'
import { chat } from '../../backend/apps/crossPlatformBackend/src/service/Llm/llmClient'
import { buildSystemPrompt, buildUserPrompt, parseReviewOutput } from '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/prompts'
import { enrichWorks } from '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/enrich'
import { detectTreeContentKind } from '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/treeKind'
import { itemGroupKey } from '../../backend/apps/crossPlatformBackend/src/service/Share/shared/itemGroupKey'

const appDir = process.cwd()
const req = createRequire(path.join(appDir, 'package.json'))
const mysql = req('mysql2/promise')

function envVal(file: string, key: string): string {
  if (!existsSync(file)) return ''
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith(key + '=')) return line.slice(key.length + 1).trim()
  }
  return ''
}

/** 本地库连接参数由 .env 经 dotenv-cli 注入（sequelize 用）；生产库连接参数只从 .env.development 读 */
const prodEnvFile = path.join(appDir, '.env.development')
const prodCfg = {
  host: envVal(prodEnvFile, 'DATABASE_HOST') || '122.51.117.18',
  port: Number(envVal(prodEnvFile, 'DATABASE_PORT') || 23303),
  user: envVal(prodEnvFile, 'USER_NAME') || 'root',
  password: envVal(prodEnvFile, 'DATABASE_PASSWORD'),
  database: envVal(prodEnvFile, 'DATABASE_NAME') || 'admin_project',
  charset: 'utf8mb4'
}

const args = process.argv.slice(2)
const arg = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=')
const flag = (name: string) => args.includes(`--${name}`)
const dryRun = flag('dry-run')
const force = flag('force')
const limit = Number(arg('limit') || 0)
const onlyIds = arg('only')?.split(',').filter(Boolean) ?? []
const statuses = (arg('status') || 'passed,suspicious').split(',').filter(Boolean)
const logDir = path.resolve(appDir, '../../../.temp/ai-name-recognition')
const suffix = dryRun ? '.dryrun' : ''
const progressFile = path.join(logDir, `review-unrecognized.progress${suffix}.jsonl`)
const reportFile = path.join(logDir, `review-unrecognized.report${suffix}.jsonl`)
const liveLog = path.join(logDir, `review-unrecognized.live${suffix}.log`)
const summaryFile = path.join(logDir, `review-unrecognized.summary${suffix}.txt`)
mkdirSync(logDir, { recursive: true })

/** 同时打印到控制台与实时日志，并用摘要文件提供「一秒可见」的进度快照 */
function emit(line: string) {
  console.log(line)
  try { appendFileSync(liveLog, line + '\n') } catch { /* ignore */ }
}
function writeSummary(done: number, total: number, ok: number, fail: number, hits: number, started: number, last: string) {
  const pct = total > 0 ? ((done / total) * 100).toFixed(1) : '0.0'
  const elapsed = (Date.now() - started) / 1000
  const rate = done > 0 ? elapsed / done : 0
  const eta = rate > 0 ? Math.round((total - done) * rate / 60) : 0
  const text = [
    `=== 未识别资源重审进度${dryRun ? '（DRY-RUN）' : ''} ===`,
    `更新：${new Date().toLocaleString('zh-CN')}`,
    `进度：${done}/${total}（${pct}%）｜成功 ${ok}｜无命中/失败 ${fail}｜命中 works ${hits}`,
    `耗时：${Math.round(elapsed)}s｜预计剩余：${eta} 分钟`,
    `最近：${last}`,
    `续跑：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --force`,
    `报告：${reportFile}`,
    ''
  ].join('\n')
  try { writeFileSync(summaryFile, text) } catch { /* ignore */ }
}

function sampleTree(tree: any, maxLines = 120): string {
  const lines: string[] = []
  const walk = (node: any, depth: number) => {
    if (lines.length >= maxLines || !node) return
    lines.push('  '.repeat(depth) + String(node.name ?? '') + (node.type === 'file' ? '' : '/'))
    for (const c of node.children ?? []) walk(c, depth + 1)
  }
  walk(tree, 0)
  return lines.join('\n')
}

/** 识别成功 = 富化后有正外部 ID 且 notFound 非 true */
function isHit(w: any): boolean {
  return Number(w?.tmdbId) > 0 && w?.notFound !== true
}

/** 复刻 ItemService.resolveItem 的合并语义（只补空、matchStatus 只升、confidence 取高），裸 SQL upsert */
function itemUpsertSql(base: Record<string, any>): { sql: string; params: any[] } {
  const id = base.id
  const cols = [
    'id', 'groupKey', 'title', 'kind', 'seasonNumber', 'externalSource', 'externalId',
    'matchStatus', 'matchConfidence', 'originalTitle', 'year', 'releaseDate', 'posterPath',
    'overview', 'voteAverage', 'genres', 'extraMeta', 'status', 'createdAt', 'updatedAt'
  ]
  const vals = cols.map((c) => base[c] ?? null)
  const updateCols = cols.filter((c) => !['id', 'groupKey', 'createdAt'].includes(c))
  // 元数据/外部 ID 只补空；matchStatus 用 CASE 只升不降；matchConfidence 取更高；updatedAt 恒更
  const sets = updateCols.map((c) => {
    if (c === 'matchStatus') return `matchStatus = CASE WHEN FIELD(${c},'pending','notFound','matched','verified') > FIELD(COALESCE(matchStatus,'pending'),'pending','notFound','matched','verified') THEN VALUES(${c}) ELSE matchStatus END`
    if (c === 'matchConfidence') return `matchConfidence = CASE WHEN matchConfidence IS NULL OR VALUES(matchConfidence) > matchConfidence THEN VALUES(matchConfidence) ELSE matchConfidence END`
    if (c === 'updatedAt') return 'updatedAt = VALUES(updatedAt)'
    return `${c} = CASE WHEN ${c} IS NULL OR ${c} = '' THEN VALUES(${c}) ELSE ${c} END`
  })
  return {
    sql: `INSERT INTO share_item (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON DUPLICATE KEY UPDATE ${sets.join(',')}`,
    params: vals
  }
}

function workToItem(work: any, now: string): Record<string, any> {
  const kind = String(work.mediaType ?? 'other')
  const season = Number(work.seasonNumber) > 0 ? Number(work.seasonNumber) : 0
  const externalId = Number(work.tmdbId) > 0 ? String(Number(work.tmdbId)) : ''
  const source = String(work.source ?? 'tmdb')
  const externalSource = source === 'googlebooks' ? 'googlebooks' : source === 'douban' ? 'douban' : source === 'rawg' ? 'rawg' : 'tmdb'
  const groupKey = itemGroupKey({ title: String(work.title ?? ''), kind, seasonNumber: season, externalSource: externalId ? externalSource : 'none', externalId })
  return {
    id: randomUUID().replace(/-/g, ''),
    groupKey,
    title: String(work.title ?? '').slice(0, 200),
    kind: kind.slice(0, 10),
    seasonNumber: season,
    externalSource: externalId ? externalSource : 'none',
    externalId,
    matchStatus: externalId ? 'matched' : 'pending',
    matchConfidence: externalId ? 0.8 : null,
    originalTitle: work.originalTitle ?? null,
    year: work.year ?? null,
    releaseDate: work.releaseDate ?? null,
    posterPath: work.posterPath ?? null,
    overview: work.overview || null,
    voteAverage: work.voteAverage ?? null,
    genres: Array.isArray(work.genres) && work.genres.length ? JSON.stringify(work.genres) : null,
    extraMeta: work.extraMeta ? JSON.stringify(work.extraMeta) : (work.sizeHint ? JSON.stringify({ sizeHint: work.sizeHint }) : null),
    status: 0,
    createdAt: now,
    updatedAt: now
  }
}

/** 合并 evidence.paths（并集），contentConfidence 仅原为空时补；JS 侧先读旧边再合并，避免 MySQL 自定义函数 */
async function upsertEdge(conn: any, itemId: string, shareId: string, evidence: any, confidence: number | null, now: string) {
  const [rows]: any[] = await conn.query('SELECT id,evidence,contentConfidence FROM share_item_map WHERE itemId=? AND shareId=?', [itemId, shareId])
  const old = rows[0]
  if (!old) {
    await conn.query(
      'INSERT INTO share_item_map (id,itemId,shareId,evidence,contentConfidence,status,createdAt,updatedAt) VALUES (?,?,?,?,?,0,?,?)',
      [randomUUID().replace(/-/g, ''), itemId, shareId, JSON.stringify(evidence), confidence, now, now]
    )
    return
  }
  const merge = (a: any, b: any) => {
    const pa = Array.isArray(a?.paths) ? a.paths : []
    const pb = Array.isArray(b?.paths) ? b.paths : []
    return { paths: [...new Set([...pa, ...pb])].slice(0, 200), ...(b?.sizeHint ? { sizeHint: b.sizeHint } : (a?.sizeHint ? { sizeHint: a.sizeHint } : {})) }
  }
  const oldEv = typeof old.evidence === 'string' ? JSON.parse(old.evidence) : old.evidence
  const merged = merge(oldEv, evidence)
  await conn.query('UPDATE share_item_map SET evidence=?, contentConfidence=?, updatedAt=? WHERE id=?', [
    JSON.stringify(merged), old.contentConfidence ?? confidence, now, old.id
  ])
}

/** 进度：已完成 id 集合（断点续跑）；结果报告逐条追加 */
function loadDone(): Set<string> {
  const s = new Set<string>()
  if (!existsSync(progressFile)) return s
  for (const line of readFileSync(progressFile, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const j = JSON.parse(line)
      if (j.id && j.done) s.add(j.id)
    } catch { /* 忽略坏行 */ }
  }
  return s
}
function markDone(id: string, ok: boolean, detail: string) {
  appendFileSync(progressFile, JSON.stringify({ id, done: true, ok, detail, at: new Date().toISOString() }) + '\n')
  appendFileSync(reportFile, JSON.stringify({ id, ok, detail, at: new Date().toISOString() }) + '\n')
}

async function main() {
  if (!dryRun && !force) {
    console.error('必须显式指定 --dry-run 或 --force')
    process.exit(2)
  }
  // initDatabase 连本地库（.env 由 dotenv-cli 注入），只为 LLM provider / metaCache / TMDB 服务；
  // 显式关掉未注册表清理，防止本地库被意外改结构。
  process.env.DB_DROP_UNREGISTERED = 'false'
  await initDatabase()

  const conn = await mysql.createConnection(prodCfg)
  try {
    const statusPh = statuses.map(() => '?').join(',')
    // 注意：JSON_TABLE 放 EXISTS 相关子查询在本库 MySQL 8.4 上恒返回 0（实测），必须用逗号 JOIN + DISTINCT
    let sql = `SELECT DISTINCT s.id, s.title, s.platform, s.fileTree, s.tmdbMeta, s.aiReviewResult, s.aiReviewStatus, s.aiReviewedAt
               FROM share s, JSON_TABLE(s.aiReviewResult, '$.works[*]' COLUMNS (w JSON PATH '$')) jt
               WHERE s.aiReviewStatus IN (${statusPh})
                 AND JSON_LENGTH(s.aiReviewResult->'$.works') > 0
                 AND (CAST(jt.w->>'$.notFound' AS CHAR)='true'
                      OR CAST(jt.w->>'$.confidence' AS DECIMAL(3,2))<=0.5)
                 AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(s.aiReviewResult,'$.engine')),'') <> 'manual-ai'`
    const params: any[] = [...statuses]
    if (onlyIds.length) {
      sql += ` AND s.id IN (${onlyIds.map(() => '?').join(',')})`
      params.push(...onlyIds)
    }
    sql += ' ORDER BY s.aiReviewedAt DESC'
    const [rows]: any[] = await conn.query(sql, params)
    const done = loadDone()
    const targets = rows.filter((r: any) => !done.has(r.id))
    const totalTargets = targets.length
    const alreadyDone = rows.filter((r: any) => done.has(r.id)).length
    emit(`待重审 ${targets.length} 条（总命中 ${rows.length}，已完成 ${alreadyDone}）`)
    emit(`实时日志：${liveLog}｜摘要：${summaryFile}`)

    const systemPrompt = buildSystemPrompt()
    let okN = 0, failN = 0, hitWorks = 0, processed = 0
    const started = Date.now()
    let lastLine = '(尚未开始)'

    for (const share of targets) {
      processed++
      if (limit > 0 && okN + failN >= limit) break
      const title = String(share.title || '').slice(0, 40)
      const prog = `[${String(processed).padStart(3, '0')}/${totalTargets} ${totalTargets ? ((processed / totalTargets) * 100).toFixed(1) : '0.0'}%]`
      const refreshSummary = (detail: string) => {
        lastLine = `${prog} ${title} ${detail}`
        writeSummary(alreadyDone + processed, rows.length, okN, failN, hitWorks, started, lastLine)
      }
      try {
        const tree = typeof share.fileTree === 'string' ? JSON.parse(share.fileTree)?.tree : share.fileTree?.tree
        if (!tree) { emit(`${prog} ${title} → 无文件树，跳过`); markDone(share.id, false, 'no_tree'); failN++; refreshSummary('no_tree'); continue }
        const treeKind = detectTreeContentKind(tree)
        const tmdbMeta = typeof share.tmdbMeta === 'string' ? JSON.parse(share.tmdbMeta) : share.tmdbMeta
        const user = buildUserPrompt({
          title: String(share.title || ''),
          platform: String(share.platform || ''),
          tmdbMeta: tmdbMeta?.title ? { title: tmdbMeta.title, originalTitle: tmdbMeta.originalTitle ?? null, mediaType: tmdbMeta.mediaType ?? 'movie', year: tmdbMeta.year ?? null } : null,
          treeText: sampleTree(tree),
          treeKind
        })
        let raw = (await chat({ system: systemPrompt, user })).text
        let parsed: Record<string, any>
        try { parsed = parseReviewOutput(raw) } catch {
          raw = (await chat({ system: systemPrompt, user: user + '\n\n（再次强调：只输出一个 JSON 对象，不要任何解释或围栏）' })).text
          parsed = parseReviewOutput(raw)
        }
        const src = typeof share.aiReviewResult === 'string' ? JSON.parse(share.aiReviewResult) : (share.aiReviewResult ?? {})
        parsed.fallbackTitle = String(share.title || '')
        if (tmdbMeta?.title) parsed.franchiseTitle = String(tmdbMeta.title)
        await enrichWorks(parsed, treeKind)
        const hits = (parsed.works ?? []).filter(isHit)
        if (hits.length === 0) {
          emit(`${prog} ${title} → LLM 重识别后仍无命中（${(parsed.works ?? []).length} 项），保留原样`)
          markDone(share.id, false, 'no_hit')
          failN++
          refreshSummary('no_hit')
          continue
        }

        // 合并进原 aiReviewResult.works：按 (tmdbId#season) 去重；
        // 保留原本已正确识别的项（正 tmdbId 且非 notFound），清掉未命中脏项，
        // 同一组键上的旧项用新富化结果替换。其余字段（legal/match/人工/engine 等）原样保留。
        const oldWorks: any[] = Array.isArray(src.works) ? src.works : []
        const hitKeys = new Set(hits.map((w: any) => `${w.tmdbId}#${w.seasonNumber ?? 0}`))
        const keptOld = oldWorks.filter((w: any) => {
          const k = `${w.tmdbId ?? 0}#${w.seasonNumber ?? 0}`
          const alreadyGood = Number(w.tmdbId) > 0 && w.notFound !== true
          return !hitKeys.has(k) && alreadyGood
        })
        const mergedWorks = [...keptOld, ...hits]
        const newResult = { ...src, works: mergedWorks }

        if (dryRun) {
          emit(`${prog} ${title} → 命中 ${hits.length} 项: ${hits.map((w: any) => `${w.title}(${w.tmdbId})`).join(' / ')}`)
          markDone(share.id, true, `dry-run hits=${hits.length}`)
          okN++
          hitWorks += hits.length
          refreshSummary(`dry-run hits=${hits.length}`)
          continue
        }

        const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
        await conn.beginTransaction()
        try {
          // 1) 更新 JSON works（不动 status / aiReviewStatus / 人工字段）
          await conn.query('UPDATE share SET aiReviewResult=?, aiReviewedAt=? WHERE id=?', [JSON.stringify(newResult), now, share.id])
          // 2) item 边表：只写命中项（正 ID），upsert 语义不删旧边
          for (const w of hits) {
            const item = workToItem(w, now)
            const stmt = itemUpsertSql(item)
            await conn.query(stmt.sql, stmt.params)
            const [ir]: any[] = await conn.query('SELECT id FROM share_item WHERE groupKey=?', [item.groupKey])
            const itemId = ir[0]?.id ?? item.id
            const evidence = w.evidence ? { paths: [String(w.evidence)].slice(0, 1), ...(w.sizeHint ? { sizeHint: w.sizeHint } : {}) } : { paths: [] }
            await upsertEdge(conn, itemId, share.id, evidence, typeof w.contentConfidence === 'number' ? w.contentConfidence : null, now)
          }
          await conn.commit()
          markDone(share.id, true, `hits=${hits.length} titles=${hits.map((w: any) => w.title).join('|').slice(0, 120)}`)
          okN++
          hitWorks += hits.length
          emit(`${prog} ${title} ✅ 命中 ${hits.length} 项并写回`)
          refreshSummary(`hits=${hits.length}`)
        } catch (e: any) {
          await conn.rollback()
          throw e
        }
      } catch (e: any) {
        failN++
        const msg = String(e?.message || e).slice(0, 200)
        markDone(share.id, false, `error: ${msg}`)
        emit(`${prog} ${title} ❌ ${msg}`)
        refreshSummary(`error: ${msg.slice(0, 60)}`)
      }
    }
    emit(`\n完成：成功 ${okN} / 失败 ${failN} / 命中 works ${hitWorks} / 耗时 ${((Date.now() - started) / 1000).toFixed(0)}s`)
    emit(`进度文件：${progressFile}\n报告文件：${reportFile}`)
    writeSummary(alreadyDone + processed, rows.length, okN, failN, hitWorks, started, '任务结束')
    emit('提示：剩余条数用 review-progress.mts 查询；直接重跑 --force 会从断点继续')
  } finally {
    await conn.end()
  }
}

await main()
