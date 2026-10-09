/** metaEnrich 小范围试跑：startJob(limit) → 轮询 → 回显状态翻转与来源分布。跑法同 import-run.mts。 */
import seq from '@/config/db'
import { metaEnrichService } from '@/service/Share/MetaEnrichService'

const limit = Math.min(50, Number(process.argv[2]) || 20)
const db: any = (seq as any).default ?? seq
const Share = db.models.Share as any

const queueBefore = await metaEnrichService.countQueue()
console.log(`[1] 刮削队列余量: ${queueBefore}，本批 limit=${limit}`)

const start = await metaEnrichService.startJob({ limit, userId: '' })
console.log('[2] startJob:', JSON.stringify(start))
if (!start.jobId) {
  console.log('队列为空或已复用进行中批次，结束')
  await (seq as any).sequelize?.close?.().catch(() => {})
  process.exit(0)
}

const deadline = Date.now() + 15 * 60 * 1000
while ((metaEnrichService as any).isRunning()) {
  await new Promise(r => setTimeout(r, 3000))
  if (Date.now() > deadline) { console.error('超时 15 分钟'); break }
}
console.log('[3] 批次已结束，回读结果：')

// 本批 = unmatched→(matched|not_found) 中 metaMeta.retrievedAt 最近的；直接查状态分布
const [dist] = await (db.models.Share as any).sequelize.query(
  `SELECT metaMatchStatus, JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.source')) src, COUNT(*) n
   FROM share WHERE metaMatchStatus <> 'unmatched'
   AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.retrievedAt')) >= DATE_FORMAT(DATE_SUB(NOW(), INTERVAL 10 MINUTE), '%Y-%m-%dT%H:%i:%sZ')
   GROUP BY metaMatchStatus, src`
)
console.log('近 10 分钟写入分布:', JSON.stringify(dist))

const sample = await Share.findAll({
  attributes: ['title', 'platform', 'metaMatchStatus'],
  where: { metaMatchStatus: ['matched', 'not_found'] as any },
  order: [['updatedAt', 'DESC']],
  limit: 8,
  raw: true
})
console.log('最新翻转样例:')
for (const s of sample) {
  console.log(`  ${s.platform.padEnd(7)} | ${String(s.title).slice(0, 26).padEnd(26)} | ${s.metaMatchStatus}`)
}
const queueAfter = await metaEnrichService.countQueue()
console.log(`[4] 队列余量: ${queueBefore} → ${queueAfter}`)
await (seq as any).sequelize?.close?.().catch(() => {})
process.exit(0)
