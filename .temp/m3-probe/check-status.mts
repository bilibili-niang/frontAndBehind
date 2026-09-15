/**
 * 诊断当前全表审查状态分布 + failed 行明细（只读）
 * 用法（在 backend/apps/crossPlatformBackend 目录下）：
 *   ../../node_modules/.bin/tsx ../../../.temp/m3-probe/check-status.mts
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
// 模型注册靠装饰器扫描（service import 链路触发）
await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.js')

console.log('models:', Object.keys(db.models || {}).length)
const Share = db.models.Share

// 全表状态分布（模型 count 逐状态）
for (const st of ['passed', 'unbound', 'suspicious', 'offline_illegal', 'failed', 'content_blocked', 'deleted_invalid']) {
  const n = await Share.count({ where: { aiReviewStatus: st } })
  if (n > 0) console.log(`   ${st.padEnd(16)} ${n} 条`)
}

// failed 行明细
const failed = (await Share.findAll({
  where: { aiReviewStatus: 'failed' },
  attributes: ['id', 'title', 'aiReviewedAt'],
  order: [['aiReviewedAt', 'DESC']],
  limit: 10
})) as any[]
console.log(`\nfailed 明细（前 ${failed.length}）:`)
for (const r of failed) {
  const s = r.get({ plain: true })
  console.log(`   ${s.id.slice(0, 8)} ${s.aiReviewedAt ? new Date(s.aiReviewedAt).toLocaleString('zh-CN', { hour12: false }) : '-'} ${String(s.title).slice(0, 30)}`)
}
const pending = await Share.count({ where: { status: 0, aiReviewStatus: null } })
console.log(`\n剩余待审: ${pending} 条`)
process.exit(0)
