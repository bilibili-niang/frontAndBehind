import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(scriptDir, '..', '..', 'backend', 'apps', 'crossPlatformBackend')
const req = createRequire(path.join(appDir, 'package.json'))
let mysql2: any
try { mysql2 = req('mysql2/promise') } catch { mysql2 = createRequire(req.resolve('sequelize'))('mysql2/promise') }
import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/index.ts'
import { buildFileTreeColumn } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/fileTreeColumn.ts'
import { LINK_STATUS } from '../../backend/packages/contracts/src/share.ts'

function parseEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(line)) {
      const i = line.indexOf('=')
      env[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return env
}
const env = parseEnv(path.join(appDir, '.env'))

const PASS = Number(process.argv[2] || '1')
const CONC = Number(process.argv[3] || '8')
const PLATS = (process.argv[4] || '').split(',').map(s => s.trim()).filter(Boolean)
const SHARD_IDX = Number(process.argv[5] || '0')
const SHARD_TOTAL = Number(process.argv[6] || '1')
const TAG = (PLATS.length ? '-' + PLATS.join('_').toLowerCase() : '') + (SHARD_TOTAL > 1 ? '-s' + SHARD_IDX : '')
const PROGRESS = path.join(scriptDir, 'tree-progress-pass' + PASS + TAG + '.jsonl')
const ATTEMPTS = path.join(scriptDir, 'tree-attempts' + TAG + '.json')

async function main() {
  const c = await mysql2.createConnection({ host: env.DATABASE_HOST, port: Number(env.DATABASE_PORT), user: env.USER_NAME, password: env.DATABASE_PASSWORD, database: env.DATABASE_NAME, dateStrings: true })
  const q = async (sql: string, vals?: any[]) => (await c.query(sql, vals))[0]
  const platFilter = PLATS.length ? " AND platform IN ('" + PLATS.join("','") + "')" : ""
  let rows = await q("SELECT id, title, url, extractCode, platform FROM share WHERE deletedAt IS NULL AND (hasTree = 0 OR fileTree IS NULL)" + platFilter) as any[]
  if (SHARD_TOTAL > 1) rows = rows.filter((_: any, i: number) => i % SHARD_TOTAL === SHARD_IDX)
  console.log('pass ' + PASS + ' 待探测: ' + rows.length + ' 条')
  const attempts: Record<string, number> = existsSync(ATTEMPTS) ? JSON.parse(readFileSync(ATTEMPTS, 'utf8')) : {}
  if (!existsSync(PROGRESS)) writeFileSync(PROGRESS, '')
  let built = 0, invalid = 0, validNoTree = 0, errorCount = 0, done = 0
  const t0 = Date.now()

  async function worker(queue: any[]) {
    while (queue.length) {
      const row = queue.shift()!
      const t = Date.now()
      let ls = -1, reason = '', treeBuilt = false
      try {
        const result = await probeShare(row.url, { extractCode: row.extractCode || null, fetchTree: true, budgetMs: 6000 })
        ls = result.linkStatus
        reason = String(result.reason || '').slice(0, 100)
        const col = buildFileTreeColumn(result)
        if (col) {
          await q('UPDATE share SET fileTree = ?, linkStatus = ?, linkCheckedAt = NOW(), updatedAt = NOW() WHERE id = ?', [JSON.stringify(col), LINK_STATUS.VALID, row.id])
          treeBuilt = true
        } else if (ls === LINK_STATUS.INVALID) {
          await q('UPDATE share SET linkStatus = ?, linkCheckedAt = NOW(), linkCheckReason = ?, updatedAt = NOW() WHERE id = ?', [LINK_STATUS.INVALID, reason, row.id])
        } else if (ls === LINK_STATUS.VALID) {
          await q('UPDATE share SET linkStatus = ?, linkCheckedAt = NOW(), updatedAt = NOW() WHERE id = ?', [LINK_STATUS.VALID, row.id])
        } // ERROR/其他：不确定不触碰 linkStatus
      } catch (e: any) {
        ls = -2; reason = String(e?.message || e).slice(0, 100)
      }
      attempts[row.id] = (attempts[row.id] || 0) + 1
      done++
      if (treeBuilt) built++
      else if (ls === LINK_STATUS.INVALID) invalid++
      else if (ls === LINK_STATUS.VALID) validNoTree++
      else errorCount++
      appendFileSync(PROGRESS, JSON.stringify({ id: row.id, p: row.platform, ls, built: treeBuilt, r: reason, ms: Date.now() - t }) + '\n')
      if (done % 100 === 0) {
        writeFileSync(ATTEMPTS, JSON.stringify(attempts))
        const el = (Date.now() - t0) / 1000
        console.log('进度 ' + done + '/' + rows.length + ' · 建树 ' + built + ' · 失效 ' + invalid + ' · 有效无树 ' + validNoTree + ' · 异常 ' + errorCount + ' · ' + el.toFixed(0) + 's · ' + (done / el * 3600).toFixed(0) + ' 条/h')
      }
    }
  }
  const queue = rows.slice()
  await Promise.all(Array.from({ length: CONC }, () => worker(queue)))
  writeFileSync(ATTEMPTS, JSON.stringify(attempts))
  const el = (Date.now() - t0) / 1000
  console.log('===== pass ' + PASS + ' 完成 =====')
  console.log('探测 ' + done + ' · 建树成功 ' + built + ' · 失效 ' + invalid + ' · 有效但无树 ' + validNoTree + ' · 异常 ' + errorCount + ' · 耗时 ' + el.toFixed(0) + 's')
  await c.end()
}
main().catch((e: any) => { console.error('失败:', e?.message || e); process.exit(1) })
