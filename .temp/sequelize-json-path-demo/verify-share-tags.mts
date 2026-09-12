/**
 * 步骤⑤修复验证：ShareTagService 两处 JOIN 查询 ORM 化（两步内存聚合）新旧结果对比
 *
 * 1. 标签引用数：新 getTypesWithTags().shareCount vs 旧 GROUP BY JOIN SQL
 * 2. AND 标签筛选：新 findShareIdsByAllTags(ids) vs 旧 HAVING COUNT(DISTINCT) SQL（取 1~3 个真实 tagId 组合）
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/sequelize-json-path-demo/verify-share-tags.mts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
require('dotenv').config({ path: new URL('../../backend/apps/crossPlatformBackend/.env', import.meta.url) })

const fileUrl = (rel: string) => require('node:url').pathToFileURL(require('node:path').resolve(import.meta.dirname ?? '.', rel))

const { shareTagService } = await import(fileUrl('../../backend/apps/crossPlatformBackend/src/service/Share/ShareTagService/index.ts'))
const seq = (await import(fileUrl('../../backend/apps/crossPlatformBackend/src/config/db.ts'))).default

const rows = (r: unknown) => (Array.isArray(r) ? (r[0] as any[]) : (r as any[]))
let fail = 0
const check = (label: string, ok: boolean, detail = '') => {
  if (!ok) fail++
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` ${detail}` : ''}`)
}

// ---- 1. 引用数对比 ----
const types = await (shareTagService as any).getTypesWithTags()
const newCounts = new Map<string, number>()
for (const t of types) for (const tag of t.tags) newCounts.set(tag.id, tag.shareCount)
const oldRows = rows(await seq.query(`
  SELECT m.tagId AS tagId, COUNT(*) AS cnt
  FROM shareTagMap m JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL
  GROUP BY m.tagId`))
check('引用数条目数一致', oldRows.length === newCounts.size, `old=${oldRows.length} new=${newCounts.size}`)
for (const r of oldRows) {
  check(`tag ${r.tagId} 引用数`, newCounts.get(String(r.tagId)) === Number(r.cnt), `new=${newCounts.get(String(r.tagId))} old=${r.cnt}`)
}

// ---- 2. AND 筛选对比 ----
const tagIds = (rows(await seq.query(
  `SELECT tagId FROM shareTagMap GROUP BY tagId ORDER BY COUNT(*) DESC LIMIT 3`
)) as Array<{ tagId: string }>).map(r => r.tagId)
const combos: string[][] = [[tagIds[0]], tagIds.slice(0, 2), tagIds]
for (const combo of combos) {
  const newIds = await (shareTagService as any).findShareIdsByAllTags(combo)
  const placeholders = combo.map(() => '?').join(',')
  const oldIds = (rows(await seq.query(
    `SELECT m.shareId AS shareId FROM shareTagMap m
     JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL
     WHERE m.tagId IN (${placeholders}) GROUP BY m.shareId HAVING COUNT(DISTINCT m.tagId) = ?`,
    { replacements: [...combo, combo.length] }
  )) as Array<{ shareId: string }>).map(r => r.shareId).sort()
  const sortedNew = [...(newIds ?? [])].sort()
  const ok = JSON.stringify(sortedNew) === JSON.stringify(oldIds)
  check(`组合 [${combo.join(',')}] 结果集一致`, ok, `new=${sortedNew.length} old=${oldIds.length}`)
}

console.log(fail === 0 ? '\n[ALL PASS] 新旧结果集全部一致' : `\n[FAIL] ${fail} 项不一致`)
await seq.close()
process.exit(fail === 0 ? 0 : 1)
