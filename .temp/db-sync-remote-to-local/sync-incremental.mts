/**
 * 远程数据库 → 本地数据库 增量同步（水位线 + 幂等 UPSERT + 结构漂移自动重建）
 *
 * 原理：
 *   1. 本地状态表 _sync_state_remote 记录每表上次同步水位（updatedAt 字符串）+ 结构指纹
 *   2. 每表只拉 WHERE <updatedAt> >= 水位 的行（含边界秒，幂等重拉防写入竞态），
 *      以 INSERT ... ON DUPLICATE KEY UPDATE 覆盖写本地
 *   3. 远程加列/改列 → 结构指纹不符 → 该表自动转全量重建
 *   4. 远程硬删除增量看不见：结束后双端 COUNT 漂移报告，远程 < 本地 → 提示 --rebuild
 *   5. 无水位但本地计数与远程相等（如刚跑过全量同步）→ 以远程 MAX(updatedAt) 播种水位
 *
 * 用法：cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/db-sync-remote-to-local/sync-incremental.mts --dry-run   # 看同步计划
 *   npx tsx ../../../.temp/db-sync-remote-to-local/sync-incremental.mts --force     # 后台执行
 *   可选：--only / --skip / --rebuild=t1,t2（强制全量重建指定表） / --batch=1000 /
 *         --concurrency=3 / --wconcurrency=4 / --no-compress / --skip-verify
 *
 * 凭据与安全防线同 sync-remote-to-local.mts。
 * 注意：全量脚本会 DROP 本地全部表（含状态表）→ 全量之后首次增量按"计数播种"秒级完成。
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try {
  mysql2 = req('mysql2/promise')
} catch {
  const seqRequire = createRequire(req.resolve('sequelize'))
  mysql2 = seqRequire('mysql2/promise')
}

// ---------- CLI ----------
const argv = process.argv.slice(2)
const has = (n: string) => argv.includes('--' + n)
function argValue(name: string): string | undefined {
  const p = argv.find((a) => a === '--' + name || a.startsWith('--' + name + '='))
  if (!p) return undefined
  if (p.includes('=')) return p.slice(p.indexOf('=') + 1)
  const i = argv.indexOf(p)
  return argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : ''
}
const DRY = has('dry-run')
const FORCE = has('force')
const SKIP_VERIFY = has('skip-verify')
const COMPRESS = !has('no-compress')
const BATCH_ROWS = Math.max(100, Number(argValue('batch') || 1000))
const TABLE_CONC = Math.max(1, Number(argValue('concurrency') || 3))
const WRITE_CONC = Math.max(1, Number(argValue('wconcurrency') || 4))
const ONLY = argValue('only')?.split(',').map((s) => s.trim()).filter(Boolean)
const SKIP = argValue('skip')?.split(',').map((s) => s.trim()).filter(Boolean)
const REBUILD = argValue('rebuild')?.split(',').map((s) => s.trim()).filter(Boolean) ?? []

// ---------- env ----------
function parseEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
      const i = line.indexOf('=')
      let v = line.slice(i + 1).trim()
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
      env[line.slice(0, i).trim()] = v
    }
  }
  return env
}
const remoteEnv = parseEnv(path.join(appDir, '.env.development'))
const localEnv = parseEnv(path.join(appDir, '.env'))

interface DbCfg { host: string; port: number; user: string; password: string; database: string }
const remoteCfg: DbCfg = {
  host: argValue('rh') || remoteEnv.DATABASE_HOST,
  port: Number(argValue('rp') || remoteEnv.DATABASE_PORT || 3306),
  user: argValue('ru') || remoteEnv.USER_NAME || 'root',
  password: argValue('rpass') || remoteEnv.DATABASE_PASSWORD || '',
  database: argValue('rdb') || remoteEnv.DATABASE_NAME || 'admin_project',
}
const localCfg: DbCfg = {
  host: argValue('lh') || localEnv.DATABASE_HOST,
  port: Number(argValue('lp') || localEnv.DATABASE_PORT || 3306),
  user: argValue('lu') || localEnv.USER_NAME || 'root',
  password: argValue('lpass') || localEnv.DATABASE_PASSWORD || '',
  database: argValue('ldb') || localEnv.DATABASE_NAME || 'admin_project',
}

// ---------- 安全防线 ----------
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])
function die(msg: string): never {
  console.error('拒绝执行：' + msg)
  process.exit(2)
}
if (!LOCAL_HOSTS.has(localCfg.host)) die('本地库 host 必须是 127.0.0.1/localhost/::1，当前 ' + localCfg.host)
if (LOCAL_HOSTS.has(remoteCfg.host)) die('远程库 host 不能是本机地址')
if (remoteCfg.host === localCfg.host && remoteCfg.port === localCfg.port && remoteCfg.database === localCfg.database)
  die('远程与本地指向同一个库')

// ---------- 连接 ----------
const STATE_TABLE = '_sync_state_remote'
function openConn(cfg: DbCfg, withDb: boolean) {
  return mysql2.createConnection({
    host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password,
    ...(withDb ? { database: cfg.database } : {}),
    charset: 'utf8mb4',
    dateStrings: true,
    jsonStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: false,
    connectTimeout: 20000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    compress: COMPRESS,
  })
}
async function tuneRemote(c: any) {
  for (const sql of ['SET SESSION max_execution_time=0', 'SET SESSION net_write_timeout=600', "SET SESSION time_zone='+00:00'"]) {
    try { await c.query(sql) } catch { /* ignore */ }
  }
}
async function tuneLocal(c: any) {
  try { await c.query("SET SESSION time_zone='+00:00'") } catch { /* ignore */ }
}
const q = async (c: any, sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
const bt = (s: string) => '\u0060' + s.replace(/\u0060/g, '\u0060\u0060') + '\u0060'
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const isTTY = !!process.stdout.isTTY

// ---------- 进度 ----------
const tableProgress = new Map<string, { seen: number; copied: number; total: number; active: boolean; mode: string }>()
let lastPrintAt = 0
function printSummary(force = false) {
  const now = Date.now()
  if (!force && now - lastPrintAt < 5000) return
  lastPrintAt = now
  const parts: string[] = []
  let done = 0, copiedAll = 0
  for (const [name, p] of tableProgress) {
    if (!p.active) done++
    copiedAll += p.copied
    if (p.active) parts.push(name + '(' + p.mode + ') ' + fmt(p.copied))
  }
  const line = '[进度] 表 ' + done + '/' + tableProgress.size + ' · 本次更新 ' + fmt(copiedAll) + ' 行' + (parts.length ? ' · 活动: ' + parts.join(' | ') : '')
  if (isTTY) process.stdout.write('\r\x1b[2K' + line)
  else console.log(line)
}
function endSummary() {
  if (isTTY) process.stdout.write('\r\x1b[2K\n')
}

// ---------- 状态表 ----------
async function ensureStateTable(lConn: any) {
  await lConn.query(
    'CREATE TABLE IF NOT EXISTS ' + bt(STATE_TABLE) + ' (' +
    'table_name VARCHAR(64) NOT NULL PRIMARY KEY,' +
    'watermark VARCHAR(40) NOT NULL DEFAULT \'\',' +
    'ddl_hash VARCHAR(64) NOT NULL DEFAULT \'\',' +
    'rows_at_sync BIGINT NOT NULL DEFAULT 0,' +
    'synced_at DATETIME NULL,' +
    'note VARCHAR(190) NULL' +
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4')
}
async function loadState(lConn: any): Promise<Map<string, any>> {
  const rows = await q(lConn, 'SELECT * FROM ' + bt(STATE_TABLE)) as any[]
  return new Map(rows.map((r: any) => [r.table_name, r]))
}
async function saveState(lConn: any, name: string, watermark: string, ddlHash: string, rowsAtSync: number, note: string) {
  await lConn.query(
    'INSERT INTO ' + bt(STATE_TABLE) + ' (table_name, watermark, ddl_hash, rows_at_sync, synced_at, note) VALUES (?,?,?,?,NOW(),?) ' +
    'ON DUPLICATE KEY UPDATE watermark=VALUES(watermark), ddl_hash=VALUES(ddl_hash), rows_at_sync=VALUES(rows_at_sync), synced_at=VALUES(synced_at), note=VALUES(note)',
    [name, watermark, ddlHash, rowsAtSync, note.slice(0, 190)])
}

// ---------- 表元信息 ----------
async function tableCols(c: any, name: string) {
  return await q(c, 'SHOW COLUMNS FROM ' + bt(name)) as any[]
}
function ddlHashOf(cols: any[]): string {
  const sig = cols.map((c: any) => [c.Field, c.Type, c.Null, c.Key, c.Default === null ? '' : c.Default, c.Extra].join('|')).join(';')
  let h = 5381
  for (let i = 0; i < sig.length; i++) h = ((h * 33) ^ sig.charCodeAt(i)) >>> 0
  return h.toString(16).padStart(8, '0')
}
function detectIncCol(cols: any[]): { col: string; insertOnly: boolean } | null {
  if (cols.find((c: any) => c.Field === 'updatedAt')) return { col: 'updatedAt', insertOnly: false }
  if (cols.find((c: any) => c.Field === 'updated_at')) return { col: 'updated_at', insertOnly: false }
  if (cols.find((c: any) => c.Field === 'createdAt')) return { col: 'createdAt', insertOnly: true }
  if (cols.find((c: any) => c.Field === 'created_at')) return { col: 'created_at', insertOnly: true }
  return null
}

// ---------- 全量复制（单表） ----------
async function copyFull(
  name: string,
  rConn: any,
  lConn: any,
  writeConns: any[],
  maxBatchBytes: number,
  incCol: string | null,
): Promise<{ rows: number; elapsed: number; remoteTotal: number; maxSeen: string }> {
  const tStart = Date.now()
  const prog = tableProgress.get(name)!
  const crtRows = await q(rConn, 'SHOW CREATE TABLE ' + bt(name)) as any[]
  await lConn.query('SET SESSION FOREIGN_KEY_CHECKS=0')
  await lConn.query('DROP TABLE IF EXISTS ' + bt(name))
  await lConn.query(crtRows[0]['Create Table'])
  const cols = await tableCols(rConn, name)
  const genIdx = new Set<number>()
  cols.forEach((c: any, i: number) => { if (/generated/i.test(String(c.Extra || ''))) genIdx.add(i) })
  const insertCols = cols.filter((_: any, i: number) => !genIdx.has(i)).map((c: any) => c.Field)
  const collist = insertCols.map((c: string) => bt(c)).join(', ')
  const cntRows = await q(rConn, 'SELECT COUNT(*) c FROM ' + bt(name)) as any[]
  const total = Number(cntRows[0].c)
  prog.total = total
  const incIdx = incCol ? cols.findIndex((c: any) => c.Field === incCol) : -1
  const rawConn = (rConn as any).connection
  const stream = rawConn.query({ sql: 'SELECT * FROM ' + bt(name), rowsAsArray: true }).stream({ highWaterMark: 8192 })
  let rowsRead = 0, rowsCopied = 0, batchNo = 0
  let pending: any[][] = []
  let pendingBytes = 0
  let maxSeen = ''
  const inflight: Promise<void>[] = []
  const estRowBytes = (vals: any[]) => {
    let b = 16
    for (const v of vals) b += typeof v === 'string' ? v.length + 12 : v && v.length !== undefined ? v.length + 8 : 10
    return b
  }
  const sanitize = (vals: any[]) => {
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i]
      if (v !== null && typeof v === 'object' && !Buffer.isBuffer(v) && !(v instanceof Date)) vals[i] = JSON.stringify(v)
    }
  }
  const submit = () => {
    const rows = pending
    const no = batchNo++
    pending = []; pendingBytes = 0
    const wConn = writeConns[no % writeConns.length]
    const p = wConn.query('INSERT INTO ' + bt(name) + ' (' + collist + ') VALUES ?', [rows]).then(() => {
      rowsCopied += rows.length
      prog.copied = rowsCopied
    })
    inflight.push(p)
    p.finally(() => {
      const i = inflight.indexOf(p)
      if (i >= 0) inflight.splice(i, 1)
    })
  }
  // 看门狗：90s 无新行 → 断流抛错（上层 reopen + 回退处理）
  let lastReadSeen = 0
  const stall = setInterval(() => {
    if (rowsRead === lastReadSeen) { try { (rConn as any).connection?.destroy?.() } catch { /* ignore */ } }
    else lastReadSeen = rowsRead
  }, 90000)
  try {
    for await (const row of stream) {
      rowsRead++; prog.seen = rowsRead
      if (incIdx >= 0) {
        const uv = row[incIdx]
        if (typeof uv === 'string' && uv > maxSeen) maxSeen = uv
      }
      const vals = genIdx.size ? row.filter((_: any, i: number) => !genIdx.has(i)) : row
      sanitize(vals)
      pending.push(vals); pendingBytes += estRowBytes(vals)
      if (pending.length >= BATCH_ROWS || pendingBytes >= maxBatchBytes) {
        submit()
        if (inflight.length >= WRITE_CONC) await Promise.race(inflight)
      }
    }
    if (pending.length) submit()
    await Promise.all(inflight)
  } finally {
    clearInterval(stall)
    try { stream.destroy() } catch { /* ignore */ }
  }
  return { rows: rowsCopied, elapsed: (Date.now() - tStart) / 1000, remoteTotal: total, maxSeen }
}

// ---------- 增量复制（单表） ----------
async function copyIncremental(
  name: string,
  incCol: string,
  watermark: string,
  rConn: any,
  writeConns: any[],
  maxBatchBytes: number,
): Promise<{ rows: number; elapsed: number; maxSeen: string }> {
  const tStart = Date.now()
  const prog = tableProgress.get(name)!
  const cols = await tableCols(rConn, name)
  const genIdx = new Set<number>()
  cols.forEach((c: any, i: number) => { if (/generated/i.test(String(c.Extra || ''))) genIdx.add(i) })
  const insertCols = cols.filter((_: any, i: number) => !genIdx.has(i)).map((c: any) => c.Field)
  const collist = insertCols.map((c: string) => bt(c)).join(', ')
  const odku = insertCols.map((c: string) => bt(c) + '=new.' + bt(c)).join(', ')
  const incIdx = cols.findIndex((c: any) => c.Field === incCol)
  const rawConn = (rConn as any).connection
  const stream = rawConn.query({
    sql: 'SELECT * FROM ' + bt(name) + ' WHERE ' + bt(incCol) + ' >= ? ORDER BY ' + bt(incCol) + ' ASC',
    values: [watermark],
    rowsAsArray: true,
  }).stream({ highWaterMark: 8192 })
  let rowsRead = 0, rowsCopied = 0, batchNo = 0
  let pending: any[][] = []
  let pendingBytes = 0
  let maxSeen = watermark
  const inflight: Promise<void>[] = []
  const sanitize = (vals: any[]) => {
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i]
      if (v !== null && typeof v === 'object' && !Buffer.isBuffer(v) && !(v instanceof Date)) vals[i] = JSON.stringify(v)
    }
  }
  const submit = () => {
    const rows = pending
    const no = batchNo++
    pending = []; pendingBytes = 0
    const wConn = writeConns[no % writeConns.length]
    const p = wConn.query('INSERT INTO ' + bt(name) + ' (' + collist + ') VALUES ? AS new ON DUPLICATE KEY UPDATE ' + odku, [rows]).then(() => {
      rowsCopied += rows.length
      prog.copied = rowsCopied
    })
    inflight.push(p)
    p.finally(() => {
      const i = inflight.indexOf(p)
      if (i >= 0) inflight.splice(i, 1)
    })
  }
  // 看门狗：90s 无新行 → 断流抛错（上层 reopen + 回退处理）
  let lastReadSeen = 0
  const stall = setInterval(() => {
    if (rowsRead === lastReadSeen) { try { (rConn as any).connection?.destroy?.() } catch { /* ignore */ } }
    else lastReadSeen = rowsRead
  }, 90000)
  try {
    for await (const row of stream) {
      rowsRead++; prog.seen = rowsRead
      const uv = row[incIdx]
      if (typeof uv === 'string' && uv > maxSeen) maxSeen = uv
      const vals = genIdx.size ? row.filter((_: any, i: number) => !genIdx.has(i)) : row
      sanitize(vals)
      pending.push(vals); pendingBytes += 16 + (typeof uv === 'string' ? uv.length : 10)
      if (pending.length >= BATCH_ROWS || pendingBytes >= maxBatchBytes) {
        submit()
        if (inflight.length >= WRITE_CONC) await Promise.race(inflight)
      }
    }
    if (pending.length) submit()
    await Promise.all(inflight)
  } finally {
    clearInterval(stall)
    try { stream.destroy() } catch { /* ignore */ }
  }
  return { rows: rowsCopied, elapsed: (Date.now() - tStart) / 1000, maxSeen }
}

// ---------- 主流程 ----------
async function main() {
  const t0 = Date.now()
  console.log('=== 远程 → 本地 增量同步（水位线 + UPSERT）===')
  console.log('远程: ' + remoteCfg.host + ':' + remoteCfg.port + '/' + remoteCfg.database + (COMPRESS ? '（压缩协议）' : '（无压缩）'))
  console.log('本地: ' + localCfg.host + ':' + localCfg.port + '/' + localCfg.database)
  console.log('并行: 表 x' + TABLE_CONC + ' · 写 x' + WRITE_CONC + ' · 批 ' + BATCH_ROWS + ' 行')
  if (REBUILD.length) console.log('强制重建: ' + REBUILD.join(', '))
  if (ONLY?.length) console.log('仅同步表: ' + ONLY.join(', '))
  if (SKIP?.length) console.log('跳过表: ' + SKIP.join(', '))

  console.log('\n[1/4] 连接与元信息 …')
  const rConn0 = await openConn(remoteCfg, true)
  await tuneRemote(rConn0)
  const lConn0 = await openConn(localCfg, true)
  await tuneLocal(lConn0)
  const rvRows = await q(rConn0, 'SELECT VERSION() v') as any[]
  const lvRows = await q(lConn0, 'SELECT VERSION() v') as any[]
  console.log('  远程 MySQL ' + rvRows[0].v + ' OK   本地 MySQL ' + lvRows[0].v + ' OK')
  const mpRows = await q(lConn0, "SHOW VARIABLES LIKE 'max_allowed_packet'") as any[]
  const packet = Number(mpRows[0].Value)
  const maxBatchBytes = Math.max(4 * 1024 * 1024, Math.min(32 * 1024 * 1024, packet * 0.5))
  await ensureStateTable(lConn0)
  const state = await loadState(lConn0)

  const tables = await q(rConn0,
    "SELECT TABLE_NAME name, TABLE_ROWS est FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'",
    [remoteCfg.database]) as any[]
  let names = tables
    .map((t: any) => t.name)
    .filter((n: any) => !ONLY?.length || ONLY.includes(n))
    .filter((n: any) => !(SKIP ?? []).includes(n))
  console.log('  远程 ' + tables.length + ' 张基础表，待处理 ' + names.length + ' 张')

  // 同步计划
  interface Task { name: string; mode: 'inc' | 'full'; reason: string; watermark: string; est: number; incCol: string | null; insertOnly: boolean }
  const tasks: Task[] = []
  const localTablesRows = await q(lConn0,
    'SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [localCfg.database]) as any[]
  const localSet = new Set(localTablesRows.map((r: any) => r.name))
  for (const t of tables) {
    const name = t.name
    if (!names.includes(name)) continue
    const est = Number(t.est || 0)
    const st: any = state.get(name)
    const cols = await tableCols(rConn0, name)
    const hash = ddlHashOf(cols)
    const inc = detectIncCol(cols)
    const incCol = inc ? inc.col : null
    const insertOnly = inc ? inc.insertOnly : false
    const hasUnique = cols.some((c: any) => c.Key === 'PRI' || c.Key === 'UNI')
    if (REBUILD.includes(name)) { tasks.push({ name, mode: 'full', reason: '指定重建', watermark: '', est, incCol, insertOnly }); continue }
    if (!localSet.has(name)) { tasks.push({ name, mode: 'full', reason: '本地缺表', watermark: '', est, incCol, insertOnly }); continue }
    if (!incCol) { tasks.push({ name, mode: 'full', reason: '无 updatedAt/createdAt 列', watermark: '', est, incCol, insertOnly }); continue }
    if (!hasUnique) { tasks.push({ name, mode: 'full', reason: '无唯一键，无法幂等 UPSERT', watermark: '', est, incCol, insertOnly }); continue }
    if (st && st.ddl_hash && st.ddl_hash !== hash) { tasks.push({ name, mode: 'full', reason: '结构变更(' + st.ddl_hash + '→' + hash + ')', watermark: '', est, incCol, insertOnly }); continue }
    if (st && st.watermark) { tasks.push({ name, mode: 'inc', reason: '水位 ' + st.watermark + (insertOnly ? '（按 ' + incCol + '，仅插入）' : ''), watermark: String(st.watermark), est, incCol, insertOnly }); continue }
    // 无状态或空水位（如 0 行表全量后落了空水位）：计数播种启发式（刚跑过全量）或转全量
    const rcRows = await q(rConn0, 'SELECT COUNT(*) c FROM ' + bt(name)) as any[]
    const lcRows = await q(lConn0, 'SELECT COUNT(*) c FROM ' + bt(name)) as any[]
    if (Number(rcRows[0].c) === Number(lcRows[0].c)) {
      const mxRows = await q(rConn0, 'SELECT MAX(' + bt(incCol) + ') m FROM ' + bt(name)) as any[]
      const wm = typeof mxRows[0].m === 'string' ? mxRows[0].m : ''
      if (!wm) { tasks.push({ name, mode: 'full', reason: '计数相等但无可用水位（空表或 MAX 为空，全量成本低）', watermark: '', est, incCol, insertOnly }); continue }
      tasks.push({ name, mode: 'inc', reason: '播种水位 ' + wm + '（计数相等 ' + fmt(Number(rcRows[0].c)) + (insertOnly ? '，按 ' + incCol + ' 仅插入' : '') + '）', watermark: wm, est, incCol, insertOnly })
    } else {
      tasks.push({ name, mode: 'full', reason: '计数不等(' + fmt(Number(rcRows[0].c)) + '≠' + fmt(Number(lcRows[0].c)) + ')且无水位', watermark: '', est, incCol, insertOnly })
    }
  }
  tasks.sort((a, b) => (a.mode === b.mode ? a.est - b.est : a.mode === 'inc' ? -1 : 1))
  const incN = tasks.filter((t) => t.mode === 'inc').length
  const fullN = tasks.filter((t) => t.mode === 'full').length
  console.log('  计划: 增量 ' + incN + ' 张 · 全量 ' + fullN + ' 张')
  for (const t of tasks) {
    console.log('    [' + (t.mode === 'inc' ? '增量' : '全量') + '] ' + String(t.name).padEnd(38) + t.reason)
    tableProgress.set(t.name, { seen: 0, copied: 0, total: t.est, active: false, mode: t.mode })
  }

  if (DRY) {
    console.log('\n[dry-run] 以上为同步计划，不写库。')
    await rConn0.end(); await lConn0.end()
    return
  }
  if (!FORCE) die('非交互环境请加 --force 明确放行')

  console.log('\n[2/4] 执行同步 …')
  const queue = tasks.slice()
  const failed: { table: string; error: string }[] = []
  const okRows: { name: string; mode: string; rows: number; elapsed: number }[] = []
  let doneCount = 0

  async function worker(_id: number) {
    let rConn = await openConn(remoteCfg, true)
    await tuneRemote(rConn)
    let lConn = await openConn(localCfg, true)
    await tuneLocal(lConn)
    const writeConns: any[] = []
    for (let i = 0; i < WRITE_CONC; i++) {
      const wc = await openConn(localCfg, true)
      await tuneLocal(wc)
      writeConns.push(wc)
    }
    const reopen = async () => {
      try { await rConn.end() } catch { /* ignore */ }
      try { await lConn.end() } catch { /* ignore */ }
      for (const c of writeConns) { try { await c.end() } catch { /* ignore */ } }
      rConn = await openConn(remoteCfg, true); await tuneRemote(rConn)
      lConn = await openConn(localCfg, true); await tuneLocal(lConn)
      for (let i = 0; i < WRITE_CONC; i++) { const wc = await openConn(localCfg, true); await tuneLocal(wc); writeConns[i] = wc }
    }
    while (queue.length) {
      const task = queue.shift()!
      const prog = tableProgress.get(task.name)!
      prog.active = true
      try {
        let result: { rows: number; elapsed: number; maxSeen: string; remoteTotal?: number }
        let modeUsed = task.mode
        const incColNow = task.incCol || (detectIncCol(await tableCols(rConn, task.name))?.col ?? null)
        if (task.mode === 'inc') {
          try {
            result = await copyIncremental(task.name, incColNow, task.watermark, rConn, writeConns, maxBatchBytes)
          } catch (e: any) {
            console.log('    ' + task.name + ' 增量失败转全量：' + String(e?.message || e).slice(0, 300) + ' | sql=' + String((e as any)?.sql || '').slice(0, 200))
            await reopen()
            modeUsed = 'full(回退)'
            result = await copyFull(task.name, rConn, lConn, writeConns, maxBatchBytes, incColNow)
          }
        } else {
          result = await copyFull(task.name, rConn, lConn, writeConns, maxBatchBytes, incColNow)
        }
        const cols2 = await tableCols(rConn, task.name)
        const hash = ddlHashOf(cols2)
        await saveState(lConn, task.name, result.maxSeen || '', hash, result.rows, modeUsed === 'inc' ? '增量' : '全量')
        doneCount++
        okRows.push({ name: task.name, mode: modeUsed, rows: result.rows, elapsed: result.elapsed })
        console.log('  [' + doneCount + '/' + tasks.length + '] OK[' + modeUsed + '] ' + task.name + '：' + fmt(result.rows) + ' 行 · ' + result.elapsed.toFixed(1) + 's · 新水位 ' + (result.maxSeen || '(无)'))
        prog.active = false
      } catch (e: any) {
        doneCount++
        console.log('  [' + doneCount + '/' + tasks.length + '] FAIL ' + task.name + '：' + (e?.code || '') + ' ' + String(e?.message || e).slice(0, 160))
        failed.push({ table: task.name, error: String(e?.message || e) })
        prog.active = false
        await reopen()
      }
      printSummary(true)
    }
    try { await rConn.end() } catch { /* ignore */ }
    for (const c of [lConn, ...writeConns]) { try { await c.end() } catch { /* ignore */ }
    }
  }

  const heartbeat = setInterval(() => printSummary(), 2000)
  await Promise.all(Array.from({ length: Math.min(TABLE_CONC, Math.max(tasks.length, 1)) }, (_, i) => worker(i)))
  clearInterval(heartbeat)
  endSummary()

  // 删除漂移检查
  if (!SKIP_VERIFY) {
    console.log('\n[3/4] 删除漂移检查（远程硬删除本地看不见）…')
    const rc0 = await openConn(remoteCfg, true); await tuneRemote(rc0)
    const lc0 = await openConn(localCfg, true); await tuneLocal(lc0)
    const drift: string[] = []
    for (const t of tasks) {
      try {
        const rcRows = await q(rc0, 'SELECT COUNT(*) c FROM ' + bt(t.name)) as any[]
        const lcRows = await q(lc0, 'SELECT COUNT(*) c FROM ' + bt(t.name)) as any[]
        const rc = Number(rcRows[0].c), lc = Number(lcRows[0].c)
        if (rc < lc) { drift.push(t.name + '（远程少 ' + fmt(lc - rc) + ' 行）') }
        console.log('  ' + (rc === lc ? 'OK   ' : rc < lc ? 'DRIFT' : 'ADD  ') + ' ' + String(t.name).padEnd(38) + ' 远程 ' + fmt(rc) + ' · 本地 ' + fmt(lc))
      } catch (e: any) {
        console.log('  SKIP ' + t.name + '：' + String(e?.message || e).slice(0, 100))
      }
    }
    if (drift.length) {
      console.log('发现疑似远程删除 ' + drift.length + ' 表：' + drift.join('、'))
      console.log('如需精确对齐：npx tsx ../../../.temp/db-sync-remote-to-local/sync-incremental.mts --force --rebuild=' + drift.map((d) => d.split('（')[0]).join(','))
    } else {
      console.log('无删除漂移 OK')
    }
    try { await rc0.end() } catch { /* ignore */ }
    try { await lc0.end() } catch { /* ignore */ }
  }

  const el = (Date.now() - t0) / 1000
  const incRows = okRows.filter((r) => r.mode === 'inc').reduce((s, r) => s + r.rows, 0)
  console.log('\n===== 增量同步总结 =====')
  console.log('完成 ' + okRows.length + '/' + tasks.length + ' 表（增量 ' + incN + ' 张更新 ' + fmt(incRows) + ' 行 · 全量 ' + fullN + ' 张），耗时 ' + (el < 60 ? el.toFixed(1) + 's' : Math.floor(el / 60) + 'm' + Math.round(el % 60) + 's'))
  if (failed.length) {
    console.log('失败 ' + failed.length + ' 项：')
    for (const f of failed) console.log('  x ' + f.table + ': ' + f.error.slice(0, 160))
  } else {
    console.log('全部成功 OK')
  }
  try { await rConn0.end() } catch { /* ignore */ }
  try { await lConn0.end() } catch { /* ignore */ }
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => { console.error('增量同步失败:', e?.message || e); process.exit(1) })
