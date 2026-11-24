/**
 * 远程数据库 → 本地数据库 全量覆盖同步 v2（清空本地 + 压缩协议 + 多表并行 + 写并发流水线 + 校验）
 *
 * v2 相对 v1 的提速点：
 *   1. mysql 协议压缩（compress，默认开，--no-compress 关闭）——WAN 上大文本行提速数倍
 *   2. 表级并行（--concurrency=3，按行数升序领表）
 *   3. 表内写并发流水线（--wconcurrency=4，读不等写）
 *   4. 批量字节上限提升（默认 32MB，受本地 max_allowed_packet 约束）
 *
 * 用法：cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts --force
 *   可选：--dry-run / --only=t1,t2 / --skip=t1,t2 / --batch=1000 / --concurrency=3 /
 *         --wconcurrency=4 / --no-compress / --skip-verify
 *
 * 凭据来源：远程 .env.development，本地 .env（不硬编码）
 * 安全防线：本地 host 必须 127.0.0.1/localhost/::1；远程 host 禁止本机；两端同库拒绝。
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
  await c.query('SET SESSION FOREIGN_KEY_CHECKS=0')
}
const q = async (c: any, sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
const bt = (s: string) => '\u0060' + s.replace(/\u0060/g, '\u0060\u0060') + '\u0060'
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const isTTY = !!process.stdout.isTTY

// ---------- 共享进度 ----------
const tableProgress = new Map<string, { read: number; copied: number; total: number; active: boolean }>()
let lastPrintAt = 0
function printSummary(force = false) {
  const now = Date.now()
  if (!force && now - lastPrintAt < 5000) return
  lastPrintAt = now
  const parts: string[] = []
  let done = 0, totalAll = 0, copiedAll = 0
  for (const [name, p] of tableProgress) {
    if (!p.active) done++
    totalAll += p.total
    copiedAll += p.copied
    if (p.active) parts.push(name + ' ' + fmt(p.copied) + '/' + fmt(p.total))
  }
  const line = '[进度] 表 ' + done + '/' + tableProgress.size + ' · 已写 ' + fmt(copiedAll) + '/' + fmt(totalAll) + ' 行' + (parts.length ? ' · 活动: ' + parts.join(' | ') : '')
  if (isTTY) process.stdout.write('\r\x1b[2K' + line)
  else console.log(line)
}
function endSummary() {
  if (isTTY) process.stdout.write('\r\x1b[2K' + '' + '\n')
}

// ---------- 单表复制（读单流 + 写并发流水线） ----------
async function copyTable(
  name: string,
  rConn: any,
  lConn: any,
  writeConns: any[],
  maxBatchBytes: number,
): Promise<{ rows: number; elapsed: number; remoteTotal: number }> {
  const tStart = Date.now()
  const prog = tableProgress.get(name)!
  // 结构
  const crtRows = await q(rConn, 'SHOW CREATE TABLE ' + bt(name)) as any[]
  await lConn.query('SET SESSION FOREIGN_KEY_CHECKS=0')
  await lConn.query('DROP TABLE IF EXISTS ' + bt(name))
  await lConn.query(crtRows[0]['Create Table'])
  // 列
  const cols = await q(rConn, 'SHOW COLUMNS FROM ' + bt(name)) as any[]
  const genIdx = new Set<number>()
  cols.forEach((c: any, i: number) => { if (/generated/i.test(String(c.Extra || ''))) genIdx.add(i) })
  const collist = cols.filter((_: any, i: number) => !genIdx.has(i)).map((c: any) => bt(c.Field)).join(', ')
  // 精确行数
  const cntRows = await q(rConn, 'SELECT COUNT(*) c FROM ' + bt(name)) as any[]
  prog.total = Number(cntRows[0].c)
  // 流式读 + 写并发
  const rawConn = (rConn as any).connection
  const stream = rawConn.query({ sql: 'SELECT * FROM ' + bt(name), rowsAsArray: true }).stream({ highWaterMark: 8192 })
  let rowsRead = 0, rowsCopied = 0, batchNo = 0
  let pending: any[][] = []
  let pendingBytes = 0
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
  try {
    for await (const row of stream) {
      rowsRead++; prog.read = rowsRead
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
    try { stream.destroy() } catch { /* ignore */ }
  }
  return { rows: rowsCopied, elapsed: (Date.now() - tStart) / 1000, remoteTotal: prog.total }
}

// ---------- 主流程 ----------
async function main() {
  const t0 = Date.now()
  console.log('=== 远程 → 本地 全量覆盖同步 v2 ===')
  console.log('远程: ' + remoteCfg.host + ':' + remoteCfg.port + '/' + remoteCfg.database + (COMPRESS ? '（压缩协议）' : '（无压缩）'))
  console.log('本地: ' + localCfg.host + ':' + localCfg.port + '/' + localCfg.database)
  console.log('并行: 表 x' + TABLE_CONC + ' · 写 x' + WRITE_CONC + ' · 批 ' + BATCH_ROWS + ' 行')
  if (ONLY?.length) console.log('仅同步表: ' + ONLY.join(', '))
  if (SKIP?.length) console.log('跳过表: ' + SKIP.join(', '))

  console.log('\n[1/4] 连接数据库 …')
  const rConn0 = await openConn(remoteCfg, true)
  await tuneRemote(rConn0)
  let lConn0: any
  try {
    lConn0 = await openConn(localCfg, true)
  } catch (e: any) {
    if (e?.code === 'ER_BAD_DB_ERROR') {
      const bare = await openConn(localCfg, false)
      await bare.query('CREATE DATABASE IF NOT EXISTS ' + bt(localCfg.database) + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci')
      await bare.end()
      lConn0 = await openConn(localCfg, true)
    } else throw e
  }
  await tuneLocal(lConn0)
  const rvRows = await q(rConn0, 'SELECT VERSION() v') as any[]
  const lvRows = await q(lConn0, 'SELECT VERSION() v') as any[]
  console.log('  远程 MySQL ' + rvRows[0].v + ' OK   本地 MySQL ' + lvRows[0].v + ' OK')
  const mpRows = await q(lConn0, "SHOW VARIABLES LIKE 'max_allowed_packet'") as any[]
  const packet = Number(mpRows[0].Value)
  const maxBatchBytes = Math.max(4 * 1024 * 1024, Math.min(32 * 1024 * 1024, packet * 0.5))
  console.log('  本地 max_allowed_packet ' + fmt(packet / 1048576) + ' MB → 单批上限 ' + fmt(maxBatchBytes / 1048576) + ' MB')

  const tables = await q(rConn0,
    "SELECT TABLE_NAME name, TABLE_ROWS est, COALESCE(DATA_LENGTH,0) bytes FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'",
    [remoteCfg.database]) as any[]
  const views = await q(rConn0,
    "SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'VIEW'",
    [remoteCfg.database]) as any[]
  let list = tables
    .filter((t: any) => !ONLY?.length || ONLY.includes(t.name))
    .filter((t: any) => !(SKIP ?? []).includes(t.name))
    .sort((a: any, b: any) => Number(a.est || 0) - Number(b.est || 0))
  console.log('  远程 ' + tables.length + ' 张基础表 + ' + views.length + ' 个视图，待同步 ' + list.length + ' 张')
  for (const t of list) tableProgress.set(t.name, { read: 0, copied: 0, total: Number(t.est || 0), active: false })

  if (DRY) {
    console.log('\n[dry-run] 表清单（按行数升序）：')
    for (const t of list) console.log('  ' + String(t.name).padEnd(40) + ' ~' + fmt(Number(t.est || 0)) + ' 行')
    await rConn0.end(); await lConn0.end()
    return
  }

  if (!FORCE) die('非交互环境请加 --force 明确放行')

  console.log('\n[2/4] 清空本地库（DROP 全部视图与表）…')
  await lConn0.query('SET SESSION FOREIGN_KEY_CHECKS=0')
  const localObjs = await q(lConn0,
    'SELECT TABLE_NAME name, TABLE_TYPE type FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [localCfg.database]) as any[]
  const localViews = localObjs.filter((t: any) => t.type === 'VIEW')
  const localTables = localObjs.filter((t: any) => t.type === 'BASE TABLE')
  let dropped = 0
  for (const v of localViews) { await lConn0.query('DROP VIEW IF EXISTS ' + bt(v.name)); dropped++ }
  for (const t of localTables) { await lConn0.query('DROP TABLE IF EXISTS ' + bt(t.name)); dropped++ }
  console.log('  本地已清空：共 DROP ' + dropped + ' 个对象（表 ' + localTables.length + ' + 视图 ' + localViews.length + '）OK')

  console.log('\n[3/4] 并行复制 ' + list.length + ' 张表 …')
  const queue = list.map((t: any) => t.name)
  const failed: { table: string; error: string }[] = []
  const okTables: string[] = []
  let doneCount = 0

  async function worker(id: number) {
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
      for (const c of [lConn, ...writeConns]) { try { await c.end() } catch { /* ignore */ } }
      rConn = await openConn(remoteCfg, true); await tuneRemote(rConn)
      lConn = await openConn(localCfg, true); await tuneLocal(lConn)
      for (let i = 0; i < WRITE_CONC; i++) { const wc = await openConn(localCfg, true); await tuneLocal(wc); writeConns[i] = wc }
    }
    while (queue.length) {
      const name = queue.shift()!
      const prog = tableProgress.get(name)!
      prog.active = true
      try {
        const r = await copyTable(name, rConn, lConn, writeConns, maxBatchBytes)
        doneCount++
        const mismatch = r.remoteTotal !== r.rows ? '（警告: 远程 ' + fmt(r.remoteTotal) + ' != 本地 ' + fmt(r.rows) + '）' : ''
        console.log('  [' + doneCount + '/' + list.length + '] OK ' + name + '：' + fmt(r.rows) + ' 行 · ' + r.elapsed.toFixed(1) + 's · ' + fmt(r.rows / Math.max(r.elapsed, 0.001)) + ' 行/s' + mismatch)
        if (r.remoteTotal !== r.rows) failed.push({ table: name, error: '行数不一致 remote=' + r.remoteTotal + ' local=' + r.rows })
        else okTables.push(name)
        prog.active = false
      } catch (e: any) {
        doneCount++
        console.log('  [' + doneCount + '/' + list.length + '] FAIL ' + name + '：' + (e?.code || '') + ' ' + String(e?.message || e).slice(0, 160))
        failed.push({ table: name, error: String(e?.message || e) })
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
  await Promise.all(Array.from({ length: Math.min(TABLE_CONC, list.length) }, (_, i) => worker(i)))
  clearInterval(heartbeat)
  endSummary()
  console.log('复制完成：OK ' + okTables.length + ' 表 · 失败 ' + failed.length + ' 表')

  if (!SKIP_VERIFY) {
    console.log('\n[4/4] 行数校验（远程 vs 本地）…')
    const rc0 = await openConn(remoteCfg, true); await tuneRemote(rc0)
    const lc0 = await openConn(localCfg, true); await tuneLocal(lc0)
    let verifyBad = 0
    for (const t of list) {
      try {
        const rcRows = await q(rc0, 'SELECT COUNT(*) c FROM ' + bt(t.name)) as any[]
        const lcRows = await q(lc0, 'SELECT COUNT(*) c FROM ' + bt(t.name)) as any[]
        const ok = Number(rcRows[0].c) === Number(lcRows[0].c)
        if (!ok) { verifyBad++; failed.push({ table: t.name, error: '校验不一致 remote=' + rcRows[0].c + ' local=' + lcRows[0].c }) }
        console.log('  ' + (ok ? 'OK  ' : 'BAD ') + String(t.name).padEnd(38) + ' 远程 ' + fmt(Number(rcRows[0].c)) + ' · 本地 ' + fmt(Number(lcRows[0].c)))
      } catch (e: any) {
        verifyBad++
        failed.push({ table: t.name, error: '校验异常: ' + String(e?.message || e) })
        console.log('  BAD ' + t.name + ' 校验异常：' + String(e?.message || e).slice(0, 120))
      }
    }
    console.log('校验完成：' + (list.length - verifyBad) + '/' + list.length + ' 一致')
    try { await rc0.end() } catch { /* ignore */ }
    try { await lc0.end() } catch { /* ignore */ }
  }

  const el = (Date.now() - t0) / 1000
  console.log('\n===== 同步总结 =====')
  console.log('成功 ' + okTables.length + '/' + list.length + ' 表，耗时 ' + (el < 60 ? el.toFixed(1) + 's' : Math.floor(el / 60) + 'm' + Math.round(el % 60) + 's'))
  if (failed.length) {
    console.log('失败/异常 ' + failed.length + ' 项：')
    for (const f of failed) console.log('  x ' + f.table + ': ' + f.error.slice(0, 160))
  } else {
    console.log('全部表同步成功 OK')
  }
  try { await rConn0.end() } catch { /* ignore */ }
  try { await lConn0.end() } catch { /* ignore */ }
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => { console.error('同步失败:', e?.message || e); process.exit(1) })
