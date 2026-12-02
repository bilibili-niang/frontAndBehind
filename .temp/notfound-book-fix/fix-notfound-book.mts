/**
 * 存量书类 notFound 逐条修复（生产库：修一条写一条）
 *
 * 安全边界（必读）：
 *   1. 生产 share/share_item/share_item_map 用独立 mysql2 直连（.env.development 参数），
 *      绝不把 sequelize initDatabase() 指向生产库（它会 sync + 清理未注册表 + 灌基础数据）。
 *   2. initDatabase() 只连本地回环库（.env 由 dotenv-cli 注入），仅供 provider 配置/metaCache；
 *      显式 DB_DROP_UNREGISTERED=false。启动自检双连接 host/port/database 不同。
 *   3. 只修「书名号+电子书格式后缀」强信号的书类 notFound（影视 notFound 不纳入）。
 *   4. outcome 三分：matched 写全 meta + 主绑定 item/边（同事务）；not_found 只刷 retrievedAt；
 *      failed（源异常/无 query/事务失败）零写库。
 *   5. 禁用 MetaEnrichService.enrichForIngest / writeBack（会写本地 sequelize 库）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --dry-run --limit=20
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --force --limit=200
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/notfound-book-fix/fix-notfound-book.mts --force          # 断点续跑
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, appendFileSync, mkdirSync, writeFileSync } from 'node:fs'

import { initDatabase } from '../../backend/apps/crossPlatformBackend/src/utils/database-check'
import { getMetaProvider } from '../../backend/apps/crossPlatformBackend/src/service/Share/MetaProvider'
import {
  parseCliArgs, isEligibleBookRow, resolveBookMeta, parseJson, deriveMetaMatchStatus,
  refreshRetrievedAt, buildItemBase, itemUpsertSql, buildShareUpdateSql, buildRetrievedAtUpdateSql,
  buildEdgeUpsertSql, buildRebindSql, buildTargetSql, COUNT_POOL_SQL, COUNT_TARGET_SQL,
  loadDoneIds, shouldPause, assertProdLocalDistinct, type BookSource, type ProviderLike, type ResolveResult
} from './core.mts'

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

export interface DbCfg { host: string; port: number; database: string }
function readDbCfg(file: string, fromEnv: boolean): DbCfg {
  const rawHost = fromEnv ? String(process.env.DATABASE_HOST ?? '') : envVal(file, 'DATABASE_HOST')
  const hostPort = rawHost.match(/^([^:]+):(\d+)$/)
  return {
    host: hostPort ? hostPort[1] : rawHost,
    port: Number(hostPort ? hostPort[2] : (fromEnv ? process.env.DATABASE_PORT : envVal(file, 'DATABASE_PORT')) || 3306),
    database: String(fromEnv ? (process.env.DATABASE_NAME ?? '') : envVal(file, 'DATABASE_NAME'))
  }
}

const opts = parseCliArgs(process.argv.slice(2))
const logDir = path.resolve(appDir, '../../../.temp/notfound-book-fix')
mkdirSync(logDir, { recursive: true })
const suffix = opts.dryRun ? '.dryrun' : ''
const progressFile = path.join(logDir, `fix-notfound-book.progress${suffix}.jsonl`)
const reportFile = path.join(logDir, `fix-notfound-book.report${suffix}.jsonl`)
const liveLog = path.join(logDir, `fix-notfound-book.live${suffix}.log`)
const summaryFile = path.join(logDir, `fix-notfound-book.summary${suffix}.txt`)

function emit(line: string): void {
  console.log(line)
  try { appendFileSync(liveLog, line + '\n') } catch { /* ignore */ }
}
function writeSummary(stats: { done: number; total: number; matched: number; notFound: number; failed: number; started: number; last: string }): void {
  const pct = stats.total > 0 ? ((stats.done / stats.total) * 100).toFixed(1) : '0.0'
  const elapsed = (Date.now() - stats.started) / 1000
  const eta = stats.done > 0 ? Math.round((stats.total - stats.done) * elapsed / stats.done / 60) : 0
  const text = [
    `=== 存量书类 notFound 修复${opts.dryRun ? '（DRY-RUN）' : ''} ===`,
    `更新：${new Date().toLocaleString('zh-CN')}`,
    `进度：${stats.done}/${stats.total}（${pct}%）｜命中 ${stats.matched}｜查无 ${stats.notFound}｜失败 ${stats.failed}`,
    `耗时：${Math.round(elapsed)}s｜预计剩余：${eta} 分钟`,
    `最近：${stats.last}`,
    `报告：${reportFile}｜实时：${liveLog}`,
    ''
  ].join('\n')
  try { writeFileSync(summaryFile, text) } catch { /* ignore */ }
}

function markDone(id: string, outcome: string, detail: string, extra: Record<string, unknown> = {}): void {
  const at = new Date().toISOString()
  appendFileSync(progressFile, JSON.stringify({ id, done: true, outcome, detail, at }) + '\n')
  appendFileSync(reportFile, JSON.stringify({ id, outcome, detail, at, ...extra }) + '\n')
}

function nowSql(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ')
}

/** 一源异常但另一源命中 → matched，errors 随报告记录 partial */
function providerFor(source: BookSource): ProviderLike {
  return getMetaProvider(source) as unknown as ProviderLike
}

/** 命中：share 主行 + item/边镜像 + 重绑，全部同一事务 */
async function writeMatched(conn: any, share: any, result: ResolveResult, now: string): Promise<void> {
  await conn.beginTransaction()
  try {
    const upd = buildShareUpdateSql({ id: share.id, title: share.title }, result.meta, deriveMetaMatchStatus(result.meta) as any, now)
    const [r]: any[] = await conn.query(upd.sql, upd.params)
    if (r?.affectedRows !== 1) throw new Error(`conflict: share 更新影响 ${r?.affectedRows ?? 0} 行`)

    const base = buildItemBase(result.meta, now)
    const stmt = itemUpsertSql(base)
    await conn.query(stmt.sql, stmt.params)
    const [ir]: any[] = await conn.query('SELECT id FROM share_item WHERE groupKey=?', [base.groupKey])
    const itemId = ir[0]?.id ?? base.id

    const [oldRows]: any[] = await conn.query(
      'SELECT DISTINCT itemId FROM share_item_map WHERE shareId=? AND evidence IS NULL AND itemId<>?',
      [share.id, itemId]
    )
    const oldIds = (oldRows ?? []).map((row: any) => String(row.itemId)).filter(Boolean)

    const edge = buildEdgeUpsertSql(itemId, share.id, now)
    await conn.query(edge.sql, edge.params)
    for (const s of buildRebindSql(oldIds, itemId, share.id)) await conn.query(s.sql, s.params)
    await conn.commit()
  } catch (e) {
    await conn.rollback()
    throw e
  }
}

/** 查无：只刷 retrievedAt，不写 item/边、不动 status */
async function writeNotFound(conn: any, share: any, originalMeta: any, now: string): Promise<void> {
  const meta = refreshRetrievedAt(originalMeta, now)
  const upd = buildRetrievedAtUpdateSql({ id: share.id, title: share.title }, meta, now)
  await conn.beginTransaction()
  try {
    const [r]: any[] = await conn.query(upd.sql, upd.params)
    if (r?.affectedRows !== 1) throw new Error(`conflict: share 更新影响 ${r?.affectedRows ?? 0} 行`)
    await conn.commit()
  } catch (e) {
    await conn.rollback()
    throw e
  }
}

export interface InitGuardDeps {
  readLocal: () => DbCfg
  readProd: () => DbCfg & Record<string, any>
  emitLine: (line: string) => void
  initialize: () => Promise<void>
  /** 生产入口传 process.exit；测试传抛异常桩以证明未继续初始化 */
  exitWith?: (code: number) => never
}

/**
 * 连接防呆：顺序必须是 读配置 → 打印两端 → 断言本地回环/两端不同 → 才 initDatabase。
 * initDatabase 会 sequelize.sync() + 灌基础数据，若 .env 误指生产必须先拦住，
 * 绝不能出现「先污染生产再被断言拦截」。
 */
export async function guardBeforeInit(deps: InitGuardDeps): Promise<{ local: DbCfg; prod: DbCfg & Record<string, any> }> {
  const prod = deps.readProd()
  const local = deps.readLocal()
  deps.emitLine(`本地库（sequelize/provider）：${local.host}:${local.port}/${local.database}`)
  deps.emitLine(`生产库（独立 mysql2）：${prod.host}:${prod.port}/${prod.database}`)
  try {
    assertProdLocalDistinct(local, prod)
  } catch (e: any) {
    deps.emitLine(`连接自检失败：${String(e?.message ?? e)}；未执行 initDatabase，进程即将退出`)
    if (deps.exitWith) deps.exitWith(2)
    throw e
  }
  // initDatabase 恒指本地：显式关掉未注册表清理，避免本地库结构被改
  process.env.DB_DROP_UNREGISTERED = 'false'
  await deps.initialize()
  return { local, prod }
}

async function main(): Promise<void> {
  if (opts.error) {
    console.error(opts.error)
    process.exit(2)
    return
  }

  // 顺序硬要求：读配置 → 打印 → 断言 → initDatabase → 生产 mysql2 连接
  const { prod } = await guardBeforeInit({
    readLocal: () => readDbCfg('', true),
    readProd: () => {
      const prodEnvFile = path.join(appDir, '.env.development')
      return {
        ...readDbCfg(prodEnvFile, false),
        user: envVal(prodEnvFile, 'USER_NAME') || 'root',
        password: envVal(prodEnvFile, 'DATABASE_PASSWORD'),
        charset: 'utf8mb4'
      }
    },
    emitLine: emit,
    initialize: () => initDatabase(),
    exitWith: (code) => process.exit(code)
  })

  const conn = await mysql.createConnection(prod)
  try {
    const [poolCount]: any[] = await conn.query(COUNT_POOL_SQL)
    const [targetCount]: any[] = await conn.query(COUNT_TARGET_SQL)
    const pool = Number(poolCount[0]?.n ?? 0)
    const target = Number(targetCount[0]?.n ?? 0)
    emit(`全量 notFound 池 ${pool} 条（预期约 12070，偏差 >30% 强制退出）｜书类强信号 ${target} 条`)
    if (pool < 12070 * 0.7 || pool > 12070 * 1.3) {
      throw new Error(`数量级自检失败：全量 notFound=${pool}，预期 12070±30%`)
    }

    const { sql, params } = buildTargetSql(opts.onlyIds)
    const [rows]: any[] = await conn.query(sql, params)
    const done = loadDoneIds(existsSync(progressFile) ? readFileSync(progressFile, 'utf8').split(/\r?\n/) : [], opts.retryFailed)
    const candidates = rows.filter(r => isEligibleBookRow(r) && !done.has(r.id))
    let targets = candidates
    if (opts.limit > 0) targets = targets.slice(0, opts.limit)
    emit(`待处理 ${targets.length} 条（SQL 命中 ${rows.length}，已跳过 ${done.size}）｜条间 ${opts.intervalMs}ms${opts.dryRun ? '｜DRY-RUN 零写库' : ''}`)
    if (targets.length === 0) { emit('无可处理行，结束'); return }

    const started = Date.now()
    let processed = 0, matched = 0, notFound = 0, failed = 0, consecutiveFailures = 0
    let last = '(尚未开始)'
    const refresh = (detail: string) => {
      last = `[${processed}/${targets.length}] ${String(targets[processed - 1]?.title ?? '').slice(0, 40)} ${detail}`
      writeSummary({ done: processed, total: targets.length, matched, notFound, failed, started, last })
    }

    for (const share of targets) {
      processed++
      const title = String(share.title ?? '').slice(0, 40)
      const prog = `[${String(processed).padStart(3, '0')}/${targets.length}]`
      let result: ResolveResult
      try {
        result = await resolveBookMeta(String(share.title ?? ''), providerFor)
      } catch (e: any) {
        // resolveBookMeta 内部已逐源吞异常；这里兜住任何意外，仍按 failed 零写库
        result = { outcome: 'failed', query: '', meta: null, source: null, candidates: [], errors: [String(e?.message ?? e)], detail: 'unexpected' }
      }

      const reportExtra = {
        title: share.title,
        query: result.query,
        source: result.source,
        candidates: result.candidates,
        errors: result.errors,
        partial: result.outcome === 'matched' && result.errors.length > 0
      }

      if (result.outcome === 'failed') {
        failed++
        consecutiveFailures++
        markDone(share.id, 'failed', result.detail, reportExtra)
        if (opts.dryRun) emit(`${prog} ${title} → failed(${result.detail}) 跳过写库（DRY-RUN 进度已记）`)
        refresh(`failed ${result.detail}`)
        if (shouldPause(consecutiveFailures)) {
          emit(`连续失败 ${consecutiveFailures} 条，自动暂停（防源整体封禁）；恢复后用 --retry-failed 续跑`)
          break
        }
      } else if (result.outcome === 'not_found') {
        notFound++
        consecutiveFailures = 0
        if (!opts.dryRun) {
          try {
            await writeNotFound(conn, share, parseJson(share.tmdbMeta), nowSql())
            markDone(share.id, 'not_found', 'retrievedAt refreshed', reportExtra)
          } catch (e: any) {
            failed++; notFound--; consecutiveFailures++
            markDone(share.id, 'failed', `conflict: ${String(e?.message ?? e).slice(0, 120)}`, reportExtra)
            refresh(`not_found conflict: ${String(e?.message ?? e).slice(0, 60)}`)
            if (shouldPause(consecutiveFailures)) break
            if (processed < targets.length) await new Promise(r => setTimeout(r, opts.intervalMs))
            continue
          }
        } else {
          markDone(share.id, 'not_found', 'dry-run: retrievedAt would be refreshed', reportExtra)
          emit(`${prog} ${title} → not_found 仅刷 retrievedAt（DRY-RUN 进度已记）`)
        }
        refresh('not_found')
      } else {
        matched++
        consecutiveFailures = 0
        if (!opts.dryRun) {
          try {
            await writeMatched(conn, share, result, nowSql())
            markDone(share.id, 'matched', result.detail, reportExtra)
            emit(`${prog} ${title} ✅ ${result.source} 命中《${result.meta.title}》并写回`)
          } catch (e: any) {
            failed++; matched--; consecutiveFailures++
            markDone(share.id, 'failed', `db: ${String(e?.message ?? e).slice(0, 120)}`, reportExtra)
            refresh(`db error: ${String(e?.message ?? e).slice(0, 60)}`)
            if (shouldPause(consecutiveFailures)) break
            if (processed < targets.length) await new Promise(r => setTimeout(r, opts.intervalMs))
            continue
          }
        } else {
          markDone(share.id, 'matched', `dry-run:${result.detail}`, reportExtra)
          emit(`${prog} ${title} → ${result.source} 命中《${result.meta.title}》（DRY-RUN 零写库，进度已记）`)
        }
        refresh(`matched:${result.source}`)
      }

      if (processed < targets.length) await new Promise(r => setTimeout(r, opts.intervalMs))
    }
    emit(`完成：命中 ${matched} / 查无 ${notFound} / 失败 ${failed} / 耗时 ${((Date.now() - started) / 1000).toFixed(0)}s`)
    writeSummary({ done: processed, total: targets.length, matched, notFound, failed, started, last: '任务结束' })
    emit(`进度：${progressFile}\n报告：${reportFile}`)
  } finally {
    await conn.end()
  }
}

// 仅在入口文件被直接执行时启动；被单测 import 时不跑 main（不连库、不写库）
const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : ''
const selfPath = path.resolve(fileURLToPath(import.meta.url))
if (invokedPath === selfPath) await main()
