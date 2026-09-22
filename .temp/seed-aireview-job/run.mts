/**
 * 0922 T6.1 验证用：直接执行 cron 的 seedBuiltinJobs()，把内置任务（含新增 aiReview）幂等写入本地库，
 * 不启动调度器（dev 环境 CRON_ENABLED !== 'true'，启动路径跳过 seed，无法在 dev 验证落库）。
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/seed-aireview-job/run.mts
 */
import { seedBuiltinJobs } from '../../backend/apps/crossPlatformBackend/src/cron'

await seedBuiltinJobs()
console.log('[seed-aireview-job] done')
process.exit(0)
