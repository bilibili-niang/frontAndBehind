/**
 * market_event_impact.targetsSnapshot 行级化回填（2026-11-16 审查修复 #1）
 *
 * 背景：marketEventAnalysis / marketNewsBatchAnalysis 历史上把「本轮全 impacts 的
 * 6 位代码并集」写进每一行 targetsSnapshot（跨事件污染），连带已回填的
 * followT1/T3/T5 + hitLevel 按错误标的集合算出。节点已改行级提取（extractTargetCodes），
 * 本脚本把存量行对齐同一口径：
 *   ① 按行 targets 重算快照（与节点同序：tradeDate+symbol 集合一次查回，
 *      ORDER BY source,direction 取首行——与节点查询完全同口径）
 *   ② 快照有变化的行 → 更新 targetsSnapshot 并清空 followT1/T3/T5/hitLevel/followFilledAt
 *      （followFilledAt IS NULL 使其重新进入 16:30 后验回填队列，用正确快照重算）
 *   ③ 快照无变化的行（单影响轮次等）→ 不动，已回填结果保持
 *
 * 提取逻辑经相对路径 import 节点侧 eventTargets.ts——口径单源，本脚本不复制正则。
 *
 * 运行（默认 dry-run）：
 *   cd backend/apps/crossPlatformBackend
 *   ../../node_modules/.bin/tsx ../../../.temp/market-snapshot-perrow/backfill.ts --apply
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { extractTargetCodes } from '../../backend/apps/crossPlatformBackend/src/service/Workflow/utils/eventTargets'

const TAG = '[snapshot-perrow]'
const APPLY = process.argv.includes('--apply')

interface EventRow {
  id: number
  tradeDate: string | Date
  targets: unknown
  targetsSnapshot: unknown
  followT1: unknown
  followT3: unknown
  followT5: unknown
  hitLevel: string | null
  followFilledAt: Date | null
}

interface SnapEntry {
  symbol: string
  name: string
  changePct: number | null
}

async function main(): Promise<void> {
  const appDir = path.resolve(__dirname, '../../backend/apps/crossPlatformBackend')
  const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
  const env = Object.fromEntries(
    envText
      .split(/\r?\n/)
      .filter(l => /^[A-Za-z_]+=.*/.test(l))
      .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
  )
  const appRequire = createRequire(path.join(appDir, 'package.json'))
  const mysql = appRequire('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.BK_DB_HOST || env.DATABASE_HOST || '122.51.117.18',
    port: Number(process.env.BK_DB_PORT || env.DATABASE_PORT || 23303),
    user: env.USER_NAME || 'root',
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME,
    timezone: '+08:00',
    dateStrings: true
  })
  const q = async <T = any>(sql: string, p?: unknown[]): Promise<T[]> => {
    const [r] = await conn.query(sql, p)
    return r as T[]
  }

  const rows = await q<EventRow>(
    `SELECT id, tradeDate, targets, targetsSnapshot, followT1, followT3, followT5, hitLevel, followFilledAt
     FROM market_event_impact ORDER BY id`
  )
  console.log(`${TAG} 扫描事件行: ${rows.length}`)

  // 行级 codes 与 (tradeDate, code) 需求集
  const codesByRow = new Map<number, string[]>()
  const dateSet = new Set<string>()
  const codeSet = new Set<string>()
  for (const r of rows) {
    const d = String(r.tradeDate).slice(0, 10)
    const codes = extractTargetCodes(r.targets)
    codesByRow.set(r.id, codes)
    if (codes.length) {
      dateSet.add(d)
      for (const c of codes) codeSet.add(c)
    }
  }

  // 行情索引：一次查回（与节点查询同口径：ORDER BY source,direction 首行胜出）
  const snapIdx = new Map<string, SnapEntry>()
  if (dateSet.size && codeSet.size) {
    const quotes = await q<{ tradeDate: string | Date; symbol: string; symbolName: string | null; changePct: number | string | null }>(
      `SELECT tradeDate, symbol, symbolName, changePct FROM market_quote_daily
       WHERE tradeDate IN (${[...dateSet].map(() => '?').join(',')})
         AND symbol IN (${[...codeSet].map(() => '?').join(',')})
       ORDER BY tradeDate ASC, symbol ASC, source ASC, direction ASC`,
      [...dateSet, ...codeSet]
    )
    for (const qt of quotes) {
      const key = `${String(qt.tradeDate).slice(0, 10)}|${qt.symbol}`
      if (snapIdx.has(key)) continue
      snapIdx.set(key, {
        symbol: String(qt.symbol),
        name: String(qt.symbolName ?? qt.symbol),
        changePct: qt.changePct === null || qt.changePct === undefined ? null : Number(qt.changePct)
      })
    }
  }

  // 逐行重算 + 比对
  const changed: number[] = []
  let unchanged = 0
  let emptyRow = 0
  for (const r of rows) {
    const d = String(r.tradeDate).slice(0, 10)
    const perRow = (codesByRow.get(r.id) ?? [])
      .map(c => snapIdx.get(`${d}|${c}`))
      .filter((s): s is SnapEntry => s !== undefined)
    const stored: SnapEntry[] = Array.isArray(r.targetsSnapshot)
      ? (r.targetsSnapshot as any[]).map(s => ({
          symbol: String(s?.symbol ?? ''),
          name: String(s?.name ?? s?.symbol ?? ''),
          changePct: s?.changePct === null || s?.changePct === undefined ? null : Number(s.changePct)
        }))
      : []
    if (JSON.stringify(perRow) === JSON.stringify(stored)) {
      unchanged += 1
      continue
    }
    if (!perRow.length) emptyRow += 1
    changed.push(r.id)
  }

  console.log(`${TAG} 快照需修正: ${changed.length} 行（修正后变空: ${emptyRow}）；无需改动: ${unchanged} 行`)

  if (!APPLY) {
    console.log(`${TAG} [dry-run] 未加 --apply，不写库。示例 id: ${changed.slice(0, 10).join(',')}`)
    await conn.end()
    return
  }

  let done = 0
  for (const id of changed) {
    const r = rows.find(x => x.id === id)!
    const d = String(r.tradeDate).slice(0, 10)
    const perRow = (codesByRow.get(id) ?? [])
      .map(c => snapIdx.get(`${d}|${c}`))
      .filter((s): s is SnapEntry => s !== undefined)
    // 快照修正 → 后验三档与 hitLevel 一并清空，回到 16:30 回填队列用正确集合重算
    await conn.query(
      `UPDATE market_event_impact
       SET targetsSnapshot = ?, followT1 = NULL, followT3 = NULL, followT5 = NULL,
           hitLevel = NULL, followFilledAt = NULL
       WHERE id = ?`,
      [JSON.stringify(perRow), id]
    )
    done += 1
  }
  console.log(`${TAG} 已更新 ${done} 行（含后验清空待重算）`)

  const [stat] = await conn.query(
    `SELECT COUNT(*) total, SUM(followFilledAt IS NULL) pending, SUM(hitLevel IS NOT NULL) leveled
     FROM market_event_impact`
  )
  console.log(`${TAG} 更新后全表: ${JSON.stringify((stat as any)[0])}（pending=待后验回填，16:30 job 会重算）`)
  await conn.end()
}

main()
  .then(() => process.exit(0))
  .catch(e => {
    console.error('失败:', e.message)
    process.exit(1)
  })
