/**
 * P3 端到端验证：真走本地库 rebindWithMask 事务写回，零外部网络调用、零脏数据。
 *
 * 策略（自建受控探针，完全不碰历史数据）：
 *  - 新建一条临时 share（随机 id/urlHash，manualMatch=1，tmdbMeta 为自造的 tmdb 条目）
 *  - 新建一条新格式 groupKey 的 share_item + 镜像边，指向同一 tmdbId
 *  - mock providers.tmdb.fetchDetail 返回该 tmdbMeta → 重绑命中同一条目/边，不摘边不建条目
 *  - 唯一变化：clearManualMatch 把 manualMatch 1→0；审计/回执用唯一 operatorId 标记
 *  - finally 按探针 id 硬删 share/边/item + 按 operatorId 删审计/回执
 *
 * 断言：① 事务提交 ② tmdbMeta 写回 ③ manualMatch 解锁 ④ app_log 审计 ⑤ userMessage 回执 ⑥ 零残留
 * 运行：cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=local dotenv -e .env -- npx tsx --tsconfig tsconfig.json ../../../.temp/db-migration-audit/e2e-rematch.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

const appDir = process.cwd()
const appRequire = createRequire(path.join(appDir, 'package.json'))
const { addAliases } = appRequire('module-alias')
addAliases({ '@': path.join(appDir, 'src') })

const seq = (await import(pathToFileURL(path.join(appDir, 'src/config/db.ts')).href)).default as any
const { providers } = await import(pathToFileURL(path.join(appDir, 'src/service/Share/MetaProvider/index.ts')).href) as any
const { metaMatchService } = await import(pathToFileURL(path.join(appDir, 'src/service/Share/MetaMatchService/index.ts')).href) as any
const { itemGroupKey } = await import(pathToFileURL(path.join(appDir, 'src/service/Share/shared/itemGroupKey.ts')).href) as any

const q = async (sql: string, repl?: any[]) => (await seq.query(sql, { replacements: repl }))[0] as any[]
const exec = async (sql: string, repl?: any[]) => seq.query(sql, { replacements: repl })
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const uuid = () => randomUUID().replace(/-/g, '')
const jstr = (v: any): string => (typeof v === 'string' ? v : JSON.stringify(v))

const OP_ID = uuid()  // 32 位，作 operatorId + userMessage.userId 查询键；审计/回执内容带前缀标记
const SHARE_ID = uuid()
const ITEM_ID = uuid()
const EDGE_ID = uuid()
const USER_ID = uuid()
const TMDB_ID = 99740001
const TITLE = `E2E探针电影${OP_ID.slice(0, 6)}`
const results: Array<{ item: string; ok: boolean; detail: string }> = []
const record = (item: string, ok: boolean, detail: string) => {
  results.push({ item, ok, detail })
  process.stdout.write(`  [${ok ? 'PASS' : 'FAIL'}] ${item} :: ${detail}\n`)
}

const fakeMeta: any = {
  tmdbId: TMDB_ID, source: 'tmdb', mediaType: 'movie', title: TITLE,
  originalTitle: TITLE, year: 2024, releaseDate: '2024-01-01',
  posterPath: '/e2e.jpg', backdropPath: null, overview: 'e2e probe', voteAverage: 7.5,
  genres: ['剧情'], notFound: false, retrievedAt: new Date().toISOString()
}
const expectedKey = itemGroupKey({ externalSource: 'tmdb', externalId: String(TMDB_ID), kind: 'movie', seasonNumber: 0, title: TITLE })

let created = false
try {
  // ---------- 1. 建受控探针：share + item + 镜像边 ----------
  await exec(
    `INSERT INTO share (id, userId, title, url, urlHash, platform, categoryId, status, linkStatus, viewCount,
       sourceType, fileTree, tmdbMeta, manualMatch, metaMatchStatus, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, 'QUARK', ?, 0, 0, 0, 'manual', NULL, ?, 1, 'matched', NOW(), NOW())`,
    [SHARE_ID, USER_ID, TITLE, `https://e2e.invalid/${SHARE_ID}`, `e2e${OP_ID}`, uuid(), JSON.stringify(fakeMeta)]
  )
  await exec(
    `INSERT INTO share_item (id, groupKey, title, kind, seasonNumber, externalSource, externalId,
       matchStatus, matchConfidence, status, createdAt, updatedAt)
     VALUES (?, ?, ?, 'movie', 0, 'tmdb', ?, 'matched', 0.9, 0, NOW(), NOW())`,
    [ITEM_ID, expectedKey, TITLE, String(TMDB_ID)]
  )
  await exec(
    `INSERT INTO share_item_map (id, itemId, shareId, evidence, contentConfidence, status, createdAt, updatedAt)
     VALUES (?, ?, ?, NULL, NULL, 0, NOW(), NOW())`,
    [EDGE_ID, ITEM_ID, SHARE_ID]
  )
  created = true
  process.stdout.write(`\n受控探针: share=${SHARE_ID} item=${ITEM_ID} groupKey=${expectedKey}\n`)

  // ---------- 2. 基线：审计/回执计数 ----------
  assert.equal(Number((await q(`SELECT COUNT(*) AS c FROM app_log WHERE message LIKE ?`, [`%${OP_ID}%`]))[0].c), 0)
  assert.equal(Number((await q(`SELECT COUNT(*) AS c FROM userMessage WHERE userId = ?`, [OP_ID]))[0].c), 0)

  // ---------- 3. mock provider ----------
  const tmdb = providers.tmdb
  const realFetchDetail = tmdb.fetchDetail
  tmdb.fetchDetail = async () => ({ ...fakeMeta })

  // ---------- 4. 真跑 rebindWithMask ----------
  const mask = { item: [], edge: [], share: ['tmdbMeta', 'manualMatch'] }
  const result = await metaMatchService.rebindWithMask(
    [SHARE_ID],
    [{ source: 'tmdb', externalId: TMDB_ID, mediaType: 'movie' }],
    mask,
    { operatorId: OP_ID, searchQuery: `${OP_ID} 片名`, clearManualMatch: true }
  )
  tmdb.fetchDetail = realFetchDetail
  record('rebindWithMask 事务提交', result.shareIds?.[0] === SHARE_ID, `主条目=${result.primaryItemIds?.length} 边=${result.changedEdges}`)

  // ---------- 5. 断言 ① 写回事务 ----------
  const after = (await q(`SELECT tmdbMeta, manualMatch, metaMatchStatus FROM share WHERE id = BINARY ?`, [SHARE_ID]))[0]
  const written = typeof after.tmdbMeta === 'string' ? JSON.parse(after.tmdbMeta) : after.tmdbMeta
  record('tmdbMeta 写回', Number(written.tmdbId) === TMDB_ID && written.title === TITLE, `tmdbId=${written.tmdbId} title=${written.title}`)

  // ---------- 6. 断言 ② force 解锁（同事务精度：断言写回后 manualMatch=0） ----------
  record('manualMatch 解锁 1→0', Number(after.manualMatch) === 0, `manualMatch=${after.manualMatch}`)

  // 审计是 2s 批量 flush
  await sleep(2600)

  // ---------- 7. 断言 ③ 审计行 ----------
  const logs = await q(`SELECT message FROM app_log WHERE message LIKE ? ORDER BY createdAt DESC LIMIT 5`, [`%${OP_ID}%`])
  const audit = logs.find(l => l.message.includes('[MetaRebind]') && l.message.includes('"after"'))
  let auditOk = false
  let auditDetail = `命中 ${logs.length} 行`
  if (audit) {
    try {
      const json = JSON.parse(audit.message.slice(audit.message.indexOf('{'), audit.message.lastIndexOf('}') + 1))
      const a = json.after?.[0]
      auditOk = json.operator === OP_ID && json.before?.[0]?.manualMatch === true && a?.manualMatch === false && Number(a?.metaId) === TMDB_ID
      auditDetail = `operator=${json.operator} before.manual=${json.before?.[0]?.manualMatch} after.manual=${a?.manualMatch} after.metaId=${a?.metaId}`
    } catch (e: any) { auditDetail = `审计 JSON 解析失败: ${e.message}` }
  }
  record('app_log 审计 before/after', auditOk, auditDetail)

  // ---------- 8. 断言 ④ 回执 ----------
  const msgs = await q(`SELECT type, level, title, content FROM userMessage WHERE userId = ? ORDER BY createdAt DESC LIMIT 5`, [OP_ID])
  const receipt = msgs.find(m => m.type === 'meta-rebind')
  record('userMessage 回执落库', Boolean(receipt && /完成/.test(receipt.title) && receipt.content?.includes(OP_ID)),
    receipt ? `${receipt.type}/${receipt.level}/${receipt.title}` : `未命中（共 ${msgs.length} 行）`)
} finally {
  // ---------- 9. 零残留：按探针 id 硬删 share/边/item + 按 RUN_ID 删审计/回执 ----------
  await sleep(2600)
  if (created) {
    await exec(`DELETE FROM share_item_map WHERE shareId = BINARY ? OR itemId = BINARY ?`, [SHARE_ID, ITEM_ID])
    await exec(`DELETE FROM share_item WHERE id = BINARY ?`, [ITEM_ID])
    await exec(`DELETE FROM share WHERE id = BINARY ?`, [SHARE_ID])
  }
  const delLog = await exec(`DELETE FROM app_log WHERE message LIKE ?`, [`%${OP_ID}%`])
  const delMsg = await exec(`DELETE FROM userMessage WHERE userId = ?`, [OP_ID])
  const leftShare = Number((await q(`SELECT COUNT(*) AS c FROM share WHERE id = BINARY ?`, [SHARE_ID]))[0].c)
  const leftItem = Number((await q(`SELECT COUNT(*) AS c FROM share_item WHERE id = BINARY ?`, [ITEM_ID]))[0].c)
  const leftEdge = Number((await q(`SELECT COUNT(*) AS c FROM share_item_map WHERE shareId = BINARY ? OR itemId = BINARY ?`, [SHARE_ID, ITEM_ID]))[0].c)
  const leftLog = Number((await q(`SELECT COUNT(*) AS c FROM app_log WHERE message LIKE ?`, [`%${OP_ID}%`]))[0].c)
  const leftMsg = Number((await q(`SELECT COUNT(*) AS c FROM userMessage WHERE userId = ?`, [OP_ID]))[0].c)
  const clean = leftShare + leftItem + leftEdge + leftLog + leftMsg === 0
  record('零残留还原', clean,
    `share=${leftShare} item=${leftItem} edge=${leftEdge} log=${leftLog} msg=${leftMsg}（清理审计=${(delLog as any)[0]?.affectedRows ?? '?'} 回执=${(delMsg as any)[0]?.affectedRows ?? '?'}）`)
  await seq.close()
}

const failed = results.filter(r => !r.ok)
process.stdout.write(`\n=== E2E 结果: ${results.length - failed.length}/${results.length} 通过 ===\n`)
if (failed.length) { process.stderr.write(`失败项: ${failed.map(f => f.item).join(', ')}\n`); process.exit(1) }
process.exit(0)
