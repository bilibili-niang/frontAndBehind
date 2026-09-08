/**
 * apply.ts: 按 corrections.json 生成 SQL + 调 /api/admin/share/tmdb-manual-bind
 * 默认 dry-run（不连库），加 --exec 走接口真改
 *
 * 运行：
 *   npx tsx ../../../.temp/tmdb-rematch/apply.ts                 (dry-run)
 *   npx tsx ../../../.temp/tmdb-rematch/apply.ts --exec         (真改)
 */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))

const CORRECTIONS = path.join(__dirname, 'corrections.json')
const SQL_FILE = path.join(__dirname, 'apply.sql')
const EXEC_LOG = path.join(__dirname, 'apply-exec.json')
const BASE = 'http://localhost:3279/api'
const ADMIN = { userName: 'admin', password: '123456' }
const EXEC = process.argv.includes('--exec')

async function login(): Promise<string> {
  const res = await fetch(`${BASE}/user/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ADMIN) })
  const j: any = await res.json()
  if (!j?.success || !j?.data?.token) throw new Error('login failed')
  return j.data.token
}

async function bind(token: string, shareId: string, tmdbId: number, mediaType: 'movie' | 'tv') {
  const res = await fetch(`${BASE}/admin/share/tmdb-manual-bind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ shareId, tmdbId, mediaType })
  })
  return res.json()
}

async function unbind(token: string, shareId: string) {
  const res = await fetch(`${BASE}/admin/share/tmdb-unbind`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ shareId })
  })
  return res.json()
}

async function main() {
  const corrections: any[] = JSON.parse(fs.readFileSync(CORRECTIONS, 'utf8'))
  const toRebind = corrections.filter(c => c.verdict === 'rebind')
  const toClear = corrections.filter(c => c.verdict === 'clear')

  console.log(`待 rebind: ${toRebind.length} 条`)
  console.log(`待 clear : ${toClear.length} 条`)
  console.log(`合计改动: ${toRebind.length + toClear.length} 条`)
  console.log(`模式: ${EXEC ? 'EXEC（真改）' : 'DRY-RUN（仅打印 SQL）'}`)

  // 生成 SQL（说明用，不执行）
  const sqls: string[] = []
  sqls.push('-- TMDB 重绑 & 错绑清理 SQL（dry-run 参考）')
  sqls.push('-- ⚠️  application 上绑带 manualMatch=true，绕过自动匹配')
  sqls.push('-- 1. clear 类：清空 tmdbMeta + 锁 manualMatch=true')
  for (const c of toClear) {
    const esc = (s: string) => String(s).replace(/'/g, "\\'")
    sqls.push(`UPDATE share SET tmdbMeta = NULL, manualMatch = 1, updatedAt = NOW() WHERE id = '${c.id}'; -- ${esc(c.reason)}`)
  }
  sqls.push('\n-- 2. rebind 类：先清再设新 meta + manualMatch=true（手动绑定的 meta 由 controller 写，SQL 仅展示预期结果）')
  for (const c of toRebind) {
    const esc = (s: string) => String(s).replace(/'/g, "\\'")
    sqls.push(`-- ${c.id}: ${esc(c.reason)}`)
    sqls.push(`--   before tmdbId=${c.current?.tmdbId} "${esc(c.current?.title || '')}" (${c.current?.year})`)
    sqls.push(`--   after  tmdbId=${c.proposed.tmdbId} "${esc(c.proposed.title)}" (${c.proposed.year})`)
    sqls.push(`UPDATE share SET manualMatch = 1, updatedAt = NOW() WHERE id = '${c.id}'; -- tmdbMeta 由 API 写入，tmdbId=${c.proposed.tmdbId}, mediaType=${c.proposed.mediaType || 'movie'}`)
  }
  fs.writeFileSync(SQL_FILE, sqls.join('\n'))
  console.log(`\n已写 ${SQL_FILE}（${sqls.length} 行，仅 SQL 预览）`)

  if (!EXEC) {
    console.log('\nDry-run 完成。加 --exec 走 API 真改：')
    console.log('  npx tsx ../../../.temp/tmdb-rematch/apply.ts --exec')
    return
  }

  // 真改：调接口
  console.log('\n开始真改…')
  const token = await login()
  const results: any[] = []

  for (let i = 0; i < toRebind.length; i++) {
    const c = toRebind[i]
    process.stdout.write(`[reb ${i + 1}/${toRebind.length}] ${c.id.slice(0, 8)} → tmdbId=${c.proposed.tmdbId} ...\r`)
    try {
      const r = await bind(token, c.id, c.proposed.tmdbId, c.proposed.mediaType || 'movie')
      results.push({ id: c.id, action: 'rebind', ok: !!r?.success, msg: r?.msg, newTitle: r?.data?.title })
    } catch (e: any) {
      results.push({ id: c.id, action: 'rebind', ok: false, msg: e?.message })
    }
  }
  for (let i = 0; i < toClear.length; i++) {
    const c = toClear[i]
    process.stdout.write(`[clr ${i + 1}/${toClear.length}] ${c.id.slice(0, 8)} ...\r`)
    try {
      const r = await unbind(token, c.id)
      results.push({ id: c.id, action: 'clear', ok: !!r?.success, msg: r?.msg })
    } catch (e: any) {
      results.push({ id: c.id, action: 'clear', ok: false, msg: e?.message })
    }
  }
  console.log()
  const okCount = results.filter(r => r.ok).length
  const failCount = results.filter(r => !r.ok).length
  console.log(`\n===== 执行结果 =====`)
  console.log(`成功 ${okCount} / 失败 ${failCount} / 合计 ${results.length}`)
  if (failCount > 0) {
    console.log('\n失败明细：')
    for (const r of results.filter(x => !x.ok)) console.log(JSON.stringify(r))
  }
  fs.writeFileSync(EXEC_LOG, JSON.stringify(results, null, 2))
  console.log(`\n已写 ${EXEC_LOG}`)
}

main().catch(e => { console.error('❌', e?.message || e); process.exit(1) })
