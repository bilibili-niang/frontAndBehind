/**
 * PAN_115 一体化重建脚本（2026-09-29 用户方案：置空审查标识 → 脚本重扫 → 确定取消的硬删）
 *
 * 模式（按序执行，可单跑）：
 *   --backup   导出 PAN_115 全量行到 backup-<日期>.json（硬删可恢复，必做一次）
 *   --reset    置空审查标识：linkStatus=0(UNCHECKED) + 清 linkCheckedAt/linkCheckReason
 *   --run      主流程：snap 分类 → 4100010 已取消=硬删 / state=true=建树+置 VALID /
 *              4100012 需码=保留置 0 等 verify 流程二阶段 / 其他=reason 记录
 *
 * 断点续跑：run 模式游标存 pan115-cursor.txt（lastId，按 id ASC）；Ctrl+C 安全（已删的已删，
 * 未处理的从游标继续）。--limit N 限制本轮处理条数；--dry-run 只分类不动数据。
 *
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/local-tree-worker/rebuild-pan115.mts --backup --reset --run
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(dir, '../../backend/apps/crossPlatformBackend')
const req = createRequire(path.resolve(appDir, 'package.json'))
req('dotenv').config({ path: path.resolve(appDir, '.env.development') })
process.chdir(appDir)
const CURSOR_FILE = path.resolve(dir, 'pan115-cursor.txt')

const args = process.argv.slice(2)
const argOf = (f: string) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? Number(args[i + 1]) : undefined }
const has = (f: string) => args.includes(f)
const MODE_BACKUP = has('--backup')
const MODE_RESET = has('--reset')
const MODE_RUN = has('--run')
const LIMIT = argOf('--limit') ?? 0
const DRY = has('--dry-run')

const mysql = req('mysql2/promise')
const conn = await mysql.createConnection({
  host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT || 3306),
  user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME, connectTimeout: 10_000,
})
const q = async (sql: string, params?: any[]) => (await conn.query(sql, params))[0] as any[]
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const shareCodeOf = (u: string) => u.match(/\/s\/([a-z0-9]+)/i)?.[1] ?? ''
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })
// Windows 管道下 Node stdout 全缓冲（面板看不到输出），每行同步落盘 progress.log 供 tail -f 实时跟随
const LOG_FILE = path.resolve(dir, 'progress.log')
const logger = (msg: string) => {
  const line = `[${ts()}] ${msg}`
  try { fs.appendFileSync(LOG_FILE, line + '\n') } catch {}
  console.error(line)
}
const snap = async (code: string, receiveCode?: string) =>
  (await fetch(`https://webapi.115.com/share/snap?share_code=${code}${receiveCode ? `&receive_code=${receiveCode}` : ''}&offset=0&limit=1150`, { headers: { 'User-Agent': UA, Referer: 'https://115.com/' }, signal: AbortSignal.timeout(15_000) })).json()

// ---------- backup ----------
if (MODE_BACKUP) {
  const rows = await q(`SELECT * FROM share WHERE platform = 'PAN_115'`)
  const file = path.resolve(dir, `backup-pan115-${new Date().toISOString().slice(0, 10)}.json`)
  fs.writeFileSync(file, JSON.stringify(rows, null, 1))
  logger(`[${ts()}] 备份完成：${rows.length} 行 → ${file}`)
}

// ---------- reset ----------
if (MODE_RESET) {
  const [res] = await conn.query(
    `UPDATE share SET linkStatus = 0, linkCheckedAt = NULL, linkCheckReason = NULL
     WHERE platform = 'PAN_115' AND deletedAt IS NULL`
  )
  logger(`[${ts()}] 置空完成：linkStatus→0(UNCHECKED)，影响 ${(res as any).affectedRows} 行`)
}

// ---------- run ----------
if (MODE_RUN) {
  const lastId = fs.existsSync(CURSOR_FILE) ? fs.readFileSync(CURSOR_FILE, 'utf-8').trim() : ''
  const rows = await q(
    `SELECT id, url, extractCode, title FROM share
     WHERE platform = 'PAN_115' AND deletedAt IS NULL AND id > ?
     ORDER BY id ASC LIMIT ${Math.min(LIMIT || 500, 500)}`, [lastId]
  )
  logger(`[${ts()}] run 开始：本轮 ${rows.length} 条（游标 lastId=${lastId || '起点'}${DRY ? '，DRY-RUN' : ''}）`)

  let deleted = 0, treeBuilt = 0, needCode = 0, otherErr = 0, skipped = 0
  const deleteIds: string[] = []

  for (const [i, r] of rows.entries()) {
    const code = shareCodeOf(r.url)
    if (!code) { skipped++; continue }
    let snapRes: any = null
    try { snapRes = await snap(code) } catch (e: any) { skipped++; logger(`[${ts()}] #${r.id.slice(0, 8)} 请求异常: ${e?.message?.slice(0, 60)}`); await sleep(2000); continue }

    if (snapRes.errno === 4100010) {
      // 确定已取消分享 → 硬删除（用户 2026-09-29 授权）
      deleteIds.push(r.id)
      deleted++
      if (!DRY && deleteIds.length >= 100) {
        await q(`DELETE FROM share WHERE id IN (${deleteIds.map(() => '?').join(',')})`, deleteIds)
        deleteIds.length = 0
      }
    } else if (snapRes.state === true) {
      // 活分享（免码或已带码直接可见）→ 建树
      const list: any[] = snapRes.list ?? []
      const tree = {
        name: String(r.title ?? '115分享').slice(0, 200),
        type: 'dir' as const,
        children: list.map((f: any) => ({
          name: String(f.n ?? f.file_name ?? '未命名').slice(0, 200),
          type: (f.fc === 1 || String(f.fid ?? '').length === 0) ? 'dir' as const : 'file' as const,
          ...(f.s != null ? { size: Number(f.s) } : {})
        }))
      }
      if (!DRY) {
        await q(
          `UPDATE share SET fileTree = ?, linkStatus = 1, linkCheckedAt = NOW(), linkCheckReason = '115 snap 分类重建' WHERE id = ?`,
          [JSON.stringify({ version: 1, tree, fileCount: snapRes.count ?? list.length, totalSize: null, probedAt: new Date().toISOString(), truncated: false }), r.id]
        )
      }
      treeBuilt++
      if (treeBuilt <= 3) logger(`[${ts()}] 建树样例 ${r.id.slice(0, 8)}: count=${snapRes.count} 首条=${list[0] ? JSON.stringify(list[0]).slice(0, 220) : '(空列表)'}`)
    } else if (snapRes.errno === 4100012) {
      // 活分享但需访问码：保留（verify 提码流程二阶段接入），置 0 + reason
      if (!DRY) {
        await q(`UPDATE share SET linkStatus = 0, linkCheckedAt = NOW(), linkCheckReason = '115需访问码待提码' WHERE id = ?`, [r.id])
      }
      needCode++
    } else {
      otherErr++
      if (otherErr <= 5) logger(`[${ts()}] 其他响应 id=${r.id.slice(0, 8)} errno=${snapRes.errno} error=${String(snapRes.error ?? '').slice(0, 40)}`)
    }

    if ((i + 1) % 50 === 0) {
      const remain = await q(`SELECT COUNT(*) AS n FROM share WHERE platform='PAN_115' AND deletedAt IS NULL`)
      logger(`[${ts()}] 进度 ${i + 1}/${rows.length}：已删 ${deleted} 建树 ${treeBuilt} 需码 ${needCode} 其他 ${otherErr} | 表内余 ${remain[0].n}`)
      fs.writeFileSync(CURSOR_FILE, r.id)
    }
    await sleep(1200)
  }

  if (!DRY && deleteIds.length) {
    await q(`DELETE FROM share WHERE id IN (${deleteIds.map(() => '?').join(',')})`, deleteIds)
    deleteIds.length = 0
  }
  const remain = await q(`SELECT COUNT(*) AS n FROM share WHERE platform='PAN_115' AND deletedAt IS NULL`)
  logger(`\n[${ts()}] run 完成：删除 ${deleted} | 建树 ${treeBuilt} | 需码保留 ${needCode} | 其他 ${otherErr} | 跳过 ${skipped} | 表内余 ${remain[0].n}`)
  const last = rows[rows.length - 1]
  if (last && rows.length >= 500) { fs.writeFileSync(CURSOR_FILE, last.id); logger(`游标已推进到 ${last.id}（还有剩余请重跑 --run 续批）`) }
  else if (last) { fs.writeFileSync(CURSOR_FILE, last.id) }
}
await conn.end()
process.exit(0)
