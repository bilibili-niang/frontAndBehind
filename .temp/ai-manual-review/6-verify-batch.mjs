/**
 * 6-verify-batch.mjs
 *
 * 直接查 share 表，看 apply-result-{offset}.json 中 12 个 id 的实际 aiReviewStatus /
 * aiReviewResult / aiReviewedAt 是不是 expected 一致。这是「执行前置检查」的硬保证。
 *
 * 用法：
 *   cd backend && node ../.temp/ai-manual-review/6-verify-batch.mjs 0
 *
 * 输出 verify-result-{offset}.json：
 *   - 每条的 expected vs actual 对比
 *   - 全量 mismatch 清单
 *   - 全库剩余候选数（用来决定下一轮）
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..', '..')
const BACKEND_PKG = path.join(ROOT, 'backend/package.json')
const ENV_FILE = path.join(ROOT, 'backend/apps/crossPlatformBackend/.env.development')
const require = createRequire(BACKEND_PKG)
const mysql = require('mysql2/promise')

const offset = Number(process.argv[2] ?? 0)
if (!Number.isFinite(offset) || offset < 0) {
  console.error('用法: node 6-verify-batch.mjs <offset>')
  process.exit(2)
}

const applyRes = JSON.parse(readFileSync(path.join(HERE, `apply-result-${String(offset).padStart(3, '0')}.json`), 'utf8'))
const applyIn = JSON.parse(readFileSync(path.join(HERE, `apply-input-${String(offset).padStart(3, '0')}.json`), 'utf8'))

// build expected map: id → { aiReviewStatus, aiReviewResult (engine/...manualReason markers) }
const expectedById = new Map()
for (const u of applyIn.updates) {
  expectedById.set(u.id, {
    aiReviewStatus: u.aiReviewStatus,
    aiReviewResult: u.aiReviewResult,
    setDown: u.setDown,
  })
}

const envKv = Object.fromEntries(
  readFileSync(ENV_FILE, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const [k, ...rest] = l.split('=')
      return [k.trim(), rest.join('=').trim()]
    }),
)
const cfg = {
  host: envKv.DATABASE_HOST,
  port: Number(envKv.DATABASE_PORT),
  user: envKv.USER_NAME,
  password: envKv.DATABASE_PASSWORD,
  database: envKv.DATABASE_NAME,
  timezone: '+08:00',
  charset: 'utf8mb4',
}
const conn = await mysql.createConnection(cfg)

const ids = [...expectedById.keys()]
const placeholders = ids.map(() => '?').join(',')
const [rows] = await conn.query(
  `SELECT id, status, aiReviewStatus, aiReviewResult, aiReviewedAt FROM share WHERE id IN (${placeholders})`,
  ids,
)

// deep-equal：MySQL JSON 列读回时键顺序可能与 Node JSON.stringify 不同，字符串比较会假报
function deepEqual(a, b) {
  if (a === b) return true
  if (typeof a !== typeof b) return false
  if (a === null || b === null) return a === b
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return false
    if (a.length !== b.length) return false
    return a.every((x, i) => deepEqual(x, b[i]))
  }
  if (typeof a === 'object') {
    const keysA = Object.keys(a).sort()
    const keysB = Object.keys(b).sort()
    if (keysA.length !== keysB.length) return false
    if (keysA.join('|') !== keysB.join('|')) return false
    return keysA.every((k) => deepEqual(a[k], b[k]))
  }
  return false
}

const verifications = []
let mismatch = 0
for (const r of rows) {
  const expected = expectedById.get(r.id)
  const statusMatch = r.aiReviewStatus === expected.aiReviewStatus
  const resultMatch = deepEqual(r.aiReviewResult, expected.aiReviewResult)
  const setDownExpected = expected.setDown
  const setDownActual = r.status === 1
  const setDownMatch = !setDownExpected || setDownExpected === setDownActual // 仅 setDown=true 才需校验
  const allMatch = statusMatch && resultMatch && setDownMatch
  if (!allMatch) mismatch++
  verifications.push({
    id: r.id,
    aiReviewStatus_actual: r.aiReviewStatus,
    aiReviewStatus_expected: expected.aiReviewStatus,
    aiReviewStatus_match: statusMatch,
    aiReviewResult_match: resultMatch,
    setDown_expected: setDownExpected,
    setDown_actual: r.status === 1,
    setDown_match: setDownMatch,
    aiReviewedAt: r.aiReviewedAt,
    overall_match: allMatch,
  })
}

const [[totalRow]] = await conn.query(
  `SELECT COUNT(*) AS total FROM share WHERE status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL`,
)
const totalPending = Number(totalRow.total)

const outPath = path.join(HERE, `verify-result-${String(offset).padStart(3, '0')}.json`)
writeFileSync(
  outPath,
  JSON.stringify({
    ts: new Date().toISOString(),
    offset,
    totalChecked: verifications.length,
    totalMatch: verifications.filter((v) => v.overall_match).length,
    mismatch,
    totalPending,
    verifications,
  }, null, 2),
  'utf8',
)

console.log(`==> 批次 offset=${offset} 验证完成`)
console.log(`  本批核对: ${verifications.length} 条`)
console.log(`  完全匹配: ${verifications.filter((v) => v.overall_match).length}`)
console.log(`  不匹配: ${mismatch}`)
console.log(`  全库剩余候选: ${totalPending}`)
console.log(`  输出: ${outPath}`)

await conn.end()