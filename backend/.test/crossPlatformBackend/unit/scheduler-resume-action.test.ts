/**
 * 重启恢复决策单测（2026-10-10 interval 顺延 bug 修复）
 *
 * 背景：scheduler.startJob 对 interval 型任务一律 now+interval 重算，部署重启间隔
 * 小于任务 interval 时到点被无限顺延（seoPush / dataClean / shareHealth / quarkKeepAlive
 * 四个 24h 任务停摆 13 天，audit：.temp/cron-nightly-audit/readme.md）。
 * 修复：init → resumeJob 沿用 DB nextRunAt，决策表抽为纯函数便于直接单测。
 *
 * 只 import cron/resumePlan 纯模块——scheduler.ts 顶层会拉起 jobs → service → db 依赖链。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveResumeAction } from '../../../apps/crossPlatformBackend/src/cron/resumePlan'

const NOW = new Date('2026-10-10T09:00:00+08:00').getTime()

test('interval 任务到点未至：沿用 DB nextRunAt 建 timer，不再被重启顺延（bug 核心场景）', () => {
  // 昨晚 00:55 部署重启写入的 next = 今晚 00:55:29，今天白天再重启必须保住它
  const next = '2026-10-11 00:55:29'
  assert.equal(resolveResumeAction(next, NOW), 'timer')
})

test('到点已过期（停机/重启窗口撞车）：立即补跑一次', () => {
  // 昨晚 00:55:29 到点撞上部署重启，恢复时必须补跑而非顺延到明天
  const missed = '2026-10-10 00:55:29'
  assert.equal(resolveResumeAction(missed, NOW), 'catch-up')
})

test('恰好等于当前时刻：视为过期补跑（t > now 严格判断）', () => {
  assert.equal(resolveResumeAction(new Date(NOW), NOW), 'catch-up')
})

test('nextRunAt 为空：回落 startJob 重算（首次 seed / once 执行完清空）', () => {
  assert.equal(resolveResumeAction(null, NOW), 'recalculate')
  assert.equal(resolveResumeAction(undefined, NOW), 'recalculate')
})

test('非法日期串：回落重算，不抛异常', () => {
  assert.equal(resolveResumeAction('not-a-date', NOW), 'recalculate')
})

test('Date 对象与时间戳字符串两种入参等价', () => {
  const d = new Date(NOW + 3600_000)
  assert.equal(resolveResumeAction(d, NOW), 'timer')
  assert.equal(resolveResumeAction(d.toISOString(), NOW), 'timer')
})
