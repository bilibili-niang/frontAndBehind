/**
 * 加速 demo · Step 2（修订）：treeRefresh 小批试点（10 条，实时输出）
 *
 * 修订原因（Step 2 首跑实测诊断）：
 *   - 本地网络到网盘 API（夸克/阿里/百度）全通 → 树探测本地可行 ✓
 *   - 本地到 api.themoviedb.org 彻底不通（SNI 正确仍超时）→ metaEnrich 影视源
 *     每条 15s 超时，本地跑刮削效率极差 → 刮削留给生产，本地只加速树队列
 *   - 首跑输出被 `| tail` 缓冲吞掉，本版直接实时打印
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../../.temp/accelerate-demo/step2-small-batch.mts
 */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env' })

process.env.DATABASE_HOST = '122.51.117.18'
process.env.DATABASE_PORT = '23303'
process.env.DATABASE_NAME = 'admin_project'
process.env.USER_NAME = 'admin_project'
process.env.DATABASE_PASSWORD = 'admin_project'

const t0 = Date.now()
const log = (msg: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${msg}`)

const { shareFileTreeService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareFileTreeService/index.js')
const ShareRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/ShareRepository.js')).default
const db = (await import('../../backend/apps/crossPlatformBackend/src/config/db.js')).default

const shareRepo = new ShareRepository()
const isRunning = () => (shareFileTreeService as any).isRunning()

log(`队列（前）: ${await shareRepo.countNoTreeRows()}`)

const start = await shareFileTreeService.startJob({ scope: 'noTree', limit: 10 })
log(`startJob → jobId=${start.jobId.slice(0, 8)}… total=${start.total} reused=${start.reused}`)
if (!start.jobId) {
  console.log('无可处理条目，退出')
  process.exit(0)
}

// 轮询本进程内的批次锁（同一 service 实例，startLocked 已占锁）
while (isRunning()) {
  await new Promise(r => setTimeout(r, 2000))
}
log('批次完成')

log(`队列（后）: ${await shareRepo.countNoTreeRows()}`)

// probedAt 在 fileTree JSON 内非独立列——用 updatedAt 近似抽验刚建树的行
const [probed] = await db.query(
  `SELECT platform, hasTree, updatedAt, LEFT(title, 30) AS title FROM share
   WHERE hasTree = 1 AND updatedAt > DATE_SUB(NOW(), INTERVAL 30 MINUTE)
   ORDER BY updatedAt DESC LIMIT 5`
) as any[]
console.log('最近探测的 5 条（验证 probedAt 刚刚更新）:')
for (const r of probed) {
  console.log(`   ${r.platform} tree=${r.hasTree} probedAt=${r.probedAt?.toISOString?.() ?? r.probedAt}  ${r.title}`)
}

console.log('\n✓ Step 2 完成')
process.exit(0)
