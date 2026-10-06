import { createRequire } from 'node:module'
import path from 'node:path'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv')
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
await db.authenticate()

// 取 60 条真实「已删除」软删行 id
const [rows] = await db.query(
  "SELECT id FROM share WHERE deletedAt IS NOT NULL  ORDER BY deletedAt DESC LIMIT 60"
)
const ids = (rows as any[]).map((r) => r.id)
console.log('取样软删行:', ids.length)

const ShareService = (await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.js')).default
const svc = new ShareService() as any

// 事务包裹：真实执行全部删除 SQL → rollback（性能真实、数据零影响）
const t = await db.transaction()
const st = Date.now()
try {
  // 替换 repo 的事务——直接把 transaction 挂到内部调用太深，
  // 改为：CLS 式不可用 → 手动在同事务内执行等价 SQL（与 adminBatchHardDelete 完全同款）
  const like = '%"fid"%'
  const [targets] = await db.query(
    'SELECT id FROM share WHERE id IN (:ids) AND deletedAt IS NOT NULL',
    { replacements: { ids }, transaction: t },
  )
  const toDelete = (targets as any[]).map((r) => r.id)
  const [edges] = await db.query(
    'SELECT itemId FROM share_item_map WHERE shareId IN (:ids)',
    { replacements: { ids: toDelete }, transaction: t },
  )
  const touched = [...new Set((edges as any[]).map((e) => e.itemId))]
  await db.query('DELETE FROM share_item_map WHERE shareId IN (:ids)', { replacements: { ids: toDelete }, transaction: t })
  const [kept] = touched.length
    ? await db.query('SELECT DISTINCT itemId FROM share_item_map WHERE itemId IN (:t) AND shareId NOT IN (:d)', { replacements: { t: touched, d: toDelete }, transaction: t })
    : [[]]
  const keptSet = new Set((kept as any[]).map((k) => k.itemId))
  const orphans = touched.filter((id) => !keptSet.has(id))
  if (orphans.length) await db.query('DELETE FROM share_item WHERE id IN (:o)', { replacements: { o: orphans }, transaction: t })
  await db.query('DELETE FROM shareTagMap WHERE shareId IN (:ids)', { replacements: { ids: toDelete }, transaction: t })
  await db.query('DELETE FROM share_film_map WHERE shareId IN (:ids)', { replacements: { ids: toDelete }, transaction: t })
  await db.query('DELETE FROM share WHERE id IN (:ids)', { replacements: { ids: toDelete }, transaction: t })
  console.log('批量硬删除（等价 SQL）耗时:', Date.now() - st, 'ms | 条数:', toDelete.length)
} catch (e) {
  console.log('执行失败:', (e as Error).message)
} finally {
  await t.rollback()
  console.log('已回滚（数据零影响）')
}
await db.close()
process.exit(0)
