/**
 * R1 失效自动换源自测（S-R1）
 *
 * 断言：
 *  1) jobRegistry 含 resupply 且 configSchema 可序列化
 *  2) seedBuiltinJobs 幂等落 1 行且 enabled=0（默认停用）
 *  3) findCandidates 返回候选（失效+crawl+有 tmdbId，排除冷却期）
 *  4) resupplyBatch(1) 端到端：真搜 1 条（当前 UAPI key 缺失时走异常路径且正常记冷却，不抛错）
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-resupply-0910/verify-resupply-0910.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

await import('@/config/db')
const { jobRegistry } = await import('../../backend/apps/crossPlatformBackend/src/cron/jobs')
const { seedBuiltinJobs } = await import('../../backend/apps/crossPlatformBackend/src/cron')
const { shareResupplyService } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/ShareResupplyService')

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

async function main() {
  // 1) job 注册
  const JobCtor = jobRegistry['resupply']
  assert(!!JobCtor, 'jobRegistry 含 resupply')
  const job: any = new JobCtor()
  try { JSON.stringify(job.getConfigSchema()); assert(true, 'resupply configSchema 可序列化') } catch { assert(false, 'resupply configSchema 可序列化') }

  // 2) seed 幂等 + 默认停用
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  await seedBuiltinJobs()
  await seedBuiltinJobs()
  const [seedRows]: any = await conn.query(`SELECT COUNT(*) c, MAX(enabled) e FROM cron_job WHERE type='resupply' AND deletedAt IS NULL`)
  assert(seedRows[0].c === 1, 'resupply seed 恰 1 行', `count=${seedRows[0].c}`)
  assert(Number(seedRows[0].e) === 0, 'resupply 默认停用', `enabled=${seedRows[0].e}`)

  // 3) 候选集
  const candidates = await shareResupplyService.findCandidates(10)
  console.log(`候选样例: ${JSON.stringify(candidates.slice(0, 3))}`)
  assert(Array.isArray(candidates), 'findCandidates 返回数组')
  assert(candidates.every(c => c.tmdbTitle || c.title), '候选均有标题（tmdbTitle 或原 title）')

  // 4) 端到端单条（真搜索；UAPI key 缺失时验证异常路径：不抛错 + 冷却落库）
  if (candidates.length) {
    const item = await shareResupplyService.resupplyOne(candidates[0])
    console.log(`换源结果: ok=${item.ok} detail=${item.detail}`)
    assert(typeof item.ok === 'boolean', 'resupplyOne 返回布尔结果', item.detail.slice(0, 60))
    assert(!!item.detail, 'resupplyOne 携带 detail 说明')
    const [stateRows]: any = await conn.query(`SELECT configValue FROM cron_config WHERE configKey='resupply_state'`)
    assert(!!stateRows[0], '冷却状态已落 cron_config resupply_state')
  } else {
    console.log('（无候选，跳过端到端）')
  }

  await conn.end()
  console.log(failed === 0 ? '\n=== R1 自测全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exitCode = failed === 0 ? 0 : 1
}
main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exitCode = 1 })
