/** dev 直测 treeRefresh job（绕过 cron 调度器手动触发一批） */
import { createRequire } from 'node:module'
const requireFromApp = createRequire(process.cwd() + '/package.json')
requireFromApp('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const { TreeRefreshJob } = await import('../../backend/apps/crossPlatformBackend/src/cron/jobs/treeRefresh.job.js')

async function main() {
  await new Promise((r) => setTimeout(r, 2000))
  const job = new TreeRefreshJob()
  const result = await job.execute({ batchCount: 1 }, { trigger: 'manual-test' } as any)
  console.log('结果:', JSON.stringify(result, null, 1))
}
main().catch((e) => { console.error(e); process.exit(1) })
