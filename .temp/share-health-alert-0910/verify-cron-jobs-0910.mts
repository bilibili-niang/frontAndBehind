/**
 * R11/R12 自测：job 注册 + 手动执行（S1.4 / S2.5 前半）
 *
 * 断言：
 *  1) jobRegistry 含 shareHealth / alertCheck
 *  2) 两 job 的 getConfigSchema() 可 JSON 序列化（管理端动态表单依赖）
 *  3) ShareHealthJob.execute 落当天快照且 success
 *  4) AlertCheckJob.execute 巡检不抛错（有无线性告警取决于库态）
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/verify-cron-jobs-0910.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { jobRegistry } = await import('../../backend/apps/crossPlatformBackend/src/cron/jobs')
const { BUILTIN_JOB_SEEDS } = await import('../../backend/apps/crossPlatformBackend/src/cron')

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

async function main() {
  // 1) 注册
  assert(!!jobRegistry['shareHealth'], 'jobRegistry 含 shareHealth')
  assert(!!jobRegistry['alertCheck'], 'jobRegistry 含 alertCheck')

  // 2) schema 可序列化
  for (const type of ['shareHealth', 'alertCheck']) {
    const job: any = new jobRegistry[type]()
    try {
      JSON.stringify(job.getConfigSchema())
      assert(true, `${type} configSchema 可序列化`)
    } catch {
      assert(false, `${type} configSchema 可序列化`)
    }
  }

  // 3) seed 覆盖
  const seedTypes = BUILTIN_JOB_SEEDS.map(s => s.type)
  assert(seedTypes.includes('shareHealth'), 'BUILTIN_JOB_SEEDS 含 shareHealth')
  assert(seedTypes.includes('alertCheck'), 'BUILTIN_JOB_SEEDS 含 alertCheck')

  // 4) 手动执行 shareHealth
  const healthJob: any = new jobRegistry['shareHealth']()
  const r1 = await healthJob.execute({ snapshot: true }, { logId: 'selftest', jobId: 'selftest', triggerType: 'manual' })
  assert(r1.success === true, 'ShareHealthJob.execute success', r1.message)

  // 5) 手动执行 alertCheck（未配 webhook 时只记录）
  const alertJob: any = new jobRegistry['alertCheck']()
  const r2 = await alertJob.execute({}, { logId: 'selftest', jobId: 'selftest', triggerType: 'manual' })
  assert(r2.success === true, 'AlertCheckJob.execute success', r2.message)
  console.log('  alertCheck 明细:', JSON.stringify(r2.data?.alerts?.map((a: any) => a.title) || r2.data))

  console.log(failed === 0 ? '\n=== S1.4 / S2.5a 全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exitCode = failed === 0 ? 0 : 1
  process.exit(failed === 0 ? 0 : 1)
}

main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exit(1) })
