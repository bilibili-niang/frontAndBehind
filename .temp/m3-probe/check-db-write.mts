/**
 * 核验远程生产库（122.51.117.18/admin_project）AI 审查写入是否真实落库（只读）
 *
 * 查：① 全表 aiReviewStatus 分布 ② 最近 10 分钟写入的行（本轮跑批） ③ 抽查关键行
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/check-db-write.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { Op } = requireFromApp('sequelize') as typeof import('sequelize')
const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default

console.log(`连接目标: ${db.config.host}:${db.config.port}/${db.config.database}\n`)

// ① 全表审查状态分布
const dist = await db.query(
  `SELECT aiReviewStatus AS st, COUNT(*) AS n, MAX(aiReviewedAt) AS latest
   FROM share WHERE aiReviewStatus IS NOT NULL GROUP BY aiReviewStatus ORDER BY n DESC`,
  { type: 'SELECT' as any }
) as any[]
console.log('① 全表 aiReviewStatus 分布:')
let totalReviewed = 0
for (const r of dist as any[]) {
  totalReviewed += Number(r.n)
  console.log(`   ${String(r.st).padEnd(18)} ${String(r.n).padStart(5)} 条  最新写入 ${r.latest}`)
}
console.log(`   合计已审: ${totalReviewed} 条`)

// ② 最近 10 分钟写入（本轮跑批的实时证据）
const recent = (await db.models.Share.findAll({
  where: { aiReviewedAt: { [Op.gte]: new Date(Date.now() - 10 * 60 * 1000) } },
  order: [['aiReviewedAt', 'DESC']],
  limit: 8,
  attributes: ['id', 'title', 'aiReviewStatus', 'aiReviewedAt']
})) as any[]
console.log(`\n② 最近 10 分钟写入（${recent.length} 条，倒序）:`)
for (const r of recent) {
  const s = r.get({ plain: true })
  console.log(`   ${new Date(s.aiReviewedAt).toLocaleTimeString('zh-CN', { hour12: false })} [${s.aiReviewStatus}] ${String(s.title).slice(0, 28)}`)
}

// ③ 抽查关键行（含软删行需 paranoid:false）
const weakHero = (await db.models.Share.findOne({
  where: { title: '弱小英雄' },
  paranoid: false,
  attributes: ['id', 'title', 'aiReviewStatus', 'deletedAt', 'status']
})) as any
if (weakHero) {
  const s = weakHero.get({ plain: true })
  console.log(`\n③ 抽查「弱小英雄」: aiReviewStatus=${s.aiReviewStatus} deletedAt=${s.deletedAt ? '已软删 ✓' : 'null'} status=${s.status}`)
}
const moon = (await db.models.Share.findOne({
  where: { title: { [Op.like]: '月光骑士%' } },
  attributes: ['id', 'title', 'aiReviewStatus', 'fileTree']
})) as any
if (moon) {
  const s = moon.get({ plain: true })
  console.log(`   抽查「月光骑士」: aiReviewStatus=${s.aiReviewStatus} probedAt=${s.fileTree?.probedAt} totalSize=${s.fileTree?.totalSize}`)
}
process.exit(0)
