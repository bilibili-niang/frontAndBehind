/**
 * 追剧订阅（tvFollow）容错回归测试（2026-12-02 工作流 #30 run #17237 超时事故）
 *
 * 事故：checkOne() 的 TMDB 请求（15s 超时）在 try 之外，单条网络抖动抛穿
 *       followBatch() 导致整条工作流 failed。本测试锁定两处修复：
 *   ① TMDB 查询失败 → 返回 ok:false 结果 + 记 checkedAt，不抛出
 *   ② followBatch 批次兜底 → 单条 checkOne 意外异常不中断其余条目
 *
 * 手法：替换服务私有依赖（configRepo / shareRepo）与 tmdbMetaService.tmdbGet，
 *       纯内存、零 DB / 零网络。
 *
 * 运行：cd backend/apps/crossPlatformBackend &&
 *   cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/tv-follow-resilience.test.ts
 */
import { test, after } from 'node:test'
import assert from 'node:assert/strict'

import TmdbFollowService from '../../../../apps/crossPlatformBackend/src/service/Share/TmdbFollowService'
import { tmdbMetaService } from '../../../../apps/crossPlatformBackend/src/service/Share/TmdbMetaService'

const originalTmdbGet = tmdbMetaService.tmdbGet
after(() => { tmdbMetaService.tmdbGet = originalTmdbGet })

function makeService(opts: { tmdbGet?: (...args: any[]) => Promise<any> } = {}) {
  const svc = new TmdbFollowService() as any
  // 内存版 configRepo：markChecked 走 getJson/setJson
  const state: Record<string, any> = {}
  svc.configRepo = {
    getJson: async (key: string, def: any) => state[key] ?? def,
    setJson: async (key: string, val: any) => { state[key] = val }
  }
  if (opts.tmdbGet) tmdbMetaService.tmdbGet = opts.tmdbGet
  return { svc, state }
}

const candidate = { id: 'share-1', title: '测试剧', platform: 'quark', tmdbId: 123, tmdbTitle: '测试剧' }

test('① TMDB 请求超时 → checkOne 返回失败结果而不抛出，且记 checkedAt', async () => {
  const { svc, state } = makeService({
    tmdbGet: async () => { throw new Error('请求超时(15000ms)') }
  })
  const item = await svc.checkOne(candidate)
  assert.equal(item.shareId, 'share-1')
  assert.equal(item.hasNew, false)
  assert.equal(item.ok, false)
  assert.match(item.detail, /TMDB 查询失败.*请求超时/)
  assert.ok(state.tv_follow_state?.checkedAt?.['share-1'], '超时也应记 checkedAt，避免同一条反复重试')
})

test('② followBatch：单条 checkOne 抛意外异常不拖垮整批', async () => {
  const { svc } = makeService()
  const cands = [
    { ...candidate, id: 'a', tmdbTitle: 'A' },
    { ...candidate, id: 'b', tmdbTitle: 'B' },
    { ...candidate, id: 'c', tmdbTitle: 'C' }
  ]
  svc.findTvCandidates = async () => cands
  svc.checkOne = async (c: any) => {
    if (c.id === 'b') throw new Error('意外异常')
    return { shareId: c.id, title: c.tmdbTitle, hasNew: false, ok: true, detail: 'ok' }
  }
  const report = await svc.followBatch(3)
  assert.equal(report.attempted, 3, '三条都应被尝试，不能在第 2 条中断')
  assert.equal(report.items.length, 3, '报告应包含全部三条')
  assert.equal(report.items[1].ok, false)
  assert.match(report.items[1].detail, /单条追更异常.*意外异常/)
  assert.equal(report.items[2].shareId, 'c', '异常条目之后的条目仍要处理')
})

test('③ followBatch：TMDB 超时条目与正常条目混合时整批仍完成', async () => {
  const { svc } = makeService()
  const cands = [
    { ...candidate, id: 'x', tmdbTitle: 'X' },
    { ...candidate, id: 'y', tmdbTitle: 'Y' }
  ]
  svc.findTvCandidates = async () => cands
  svc.checkOne = async (c: any) => c.id === 'x'
    ? { shareId: 'x', title: 'X', hasNew: false, ok: false, detail: 'TMDB 查询失败，跳过本条' }
    : { shareId: 'y', title: 'Y', hasNew: false, ok: true, detail: 'ok' }
  const report = await svc.followBatch(2)
  assert.equal(report.attempted, 2)
  assert.equal(report.items.length, 2)
  assert.equal(report.items[0].ok, false)
  assert.equal(report.items[1].ok, true)
})
