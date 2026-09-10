/**
 * R2 剧集追更自测（S-R2）
 *
 * 断言：
 *  1) jobRegistry 含 tvFollow 且 configSchema 可序列化
 *  2) seedBuiltinJobs 幂等落 1 行且 enabled=0（默认停用）
 *  3) parseLocalProgress 纯函数单测：SxxExx/第x集/EPxx 解析 + 1080p 不误匹配 + 跨季取最大季进度
 *  4) findTvCandidates 返回候选（tv+crawl+活链+tmdbId）
 *  5) checkOne 端到端：真调 TMDB /3/tv/{id}，detail 合理且轮询状态落库
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tv-follow-0910/verify-tv-follow-0910.mts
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
const mod = await import('../../backend/apps/crossPlatformBackend/src/service/Share/TmdbFollowService')
const { tmdbFollowService, parseLocalProgress } = mod as any

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}
const tree = (...names: string[]) => {
  const build = (names: string[]): any =>
    names.length === 1 ? { name: names[0], type: 'file' } : { name: names[0], type: 'dir', children: [build(names.slice(1))] }
  return build(names)
}

async function main() {
  // 1) 注册
  const JobCtor = jobRegistry['tvFollow']
  assert(!!JobCtor, 'jobRegistry 含 tvFollow')
  const job: any = new JobCtor()
  try { JSON.stringify(job.getConfigSchema()); assert(true, 'tvFollow configSchema 可序列化') } catch { assert(false, 'tvFollow configSchema 可序列化') }

  // 2) seed
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  await seedBuiltinJobs()
  await seedBuiltinJobs()
  const [seedRows]: any = await conn.query(`SELECT COUNT(*) c, MAX(enabled) e FROM cron_job WHERE type='tvFollow' AND deletedAt IS NULL`)
  assert(seedRows[0].c === 1, 'tvFollow seed 恰 1 行', `count=${seedRows[0].c}`)
  assert(Number(seedRows[0].e) === 0, 'tvFollow 默认停用', `enabled=${seedRows[0].e}`)

  // 3) parseLocalProgress 单测（宁漏不误判）
  assert(JSON.stringify(parseLocalProgress(tree('S01E05.mkv'))) === JSON.stringify({ maxSeason: 1, maxEp: 5 }), 'S01E05 → {1,5}')
  assert(JSON.stringify(parseLocalProgress(tree('Show.S02E10.1080p.mkv', 'Show S01E12.mkv'))) === JSON.stringify({ maxSeason: 2, maxEp: 10 }), '跨季取最大季进度 {2,10}')
  assert(JSON.stringify(parseLocalProgress(tree('第12集.mp4'))) === JSON.stringify({ maxSeason: 1, maxEp: 12 }), '第12集 → {1,12}')
  assert(JSON.stringify(parseLocalProgress(tree('EP05.mp4'))) === JSON.stringify({ maxSeason: 1, maxEp: 5 }), 'EP05 → {1,5}')
  assert(parseLocalProgress(tree('1080p.x265.Hevc.mkv')) === null, '1080p/x265 不误匹配（null）')
  assert(parseLocalProgress(tree(' Ireland.EP04.1080p.mkv'))!.maxEp === 4, 'EP04 前置空格边界命中')
  assert(parseLocalProgress(null) === null, '空树 → null')

  // 4) 候选集
  const candidates = await tmdbFollowService.findTvCandidates(10)
  console.log(`候选样例: ${JSON.stringify(candidates.slice(0, 2))}`)
  assert(Array.isArray(candidates), 'findTvCandidates 返回数组')
  assert(candidates.every(c => c.tmdbId > 0 && !!c.tmdbTitle), '候选均有 tmdbId 与标题')

  // 5) 端到端单部（真调 TMDB；若搜索 provider 不可用只影响追更收录，不影响 TMDB 比对断言）
  if (candidates.length) {
    const item = await tmdbFollowService.checkOne(candidates[0])
    console.log(`追更结果: hasNew=${item.hasNew} ok=${item.ok} detail=${item.detail}`)
    assert(typeof item.hasNew === 'boolean' && !!item.detail, 'checkOne 返回 hasNew/detail')
    const [stateRows]: any = await conn.query(`SELECT configValue FROM cron_config WHERE configKey='tv_follow_state'`)
    assert(!!stateRows[0], '轮询状态已落 cron_config tv_follow_state')
  } else {
    console.log('（无候选，跳过端到端）')
  }

  await conn.end()
  console.log(failed === 0 ? '\n=== R2 自测全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exitCode = failed === 0 ? 0 : 1
}
main().catch(e => { console.error('自测脚本异常:', e?.message || e); process.exitCode = 1 })
