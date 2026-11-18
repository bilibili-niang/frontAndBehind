/**
 * logThrottle 节流工具单测（2026-11-18 日志治理，.docs/11-18 同日日志污染整改）
 *
 * 覆盖：窗口内首条放行/后续静默、窗口过期重新放行、不同 key 互不影响、
 * 容量上限保护（超限清最旧不抛错）。纯内存逻辑，不连 DB。
 * 运行：cd backend/apps/crossPlatformBackend && pnpm exec tsx --test ../../.test/crossPlatformBackend/unit/logThrottle.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { shouldLog } from '../../../apps/crossPlatformBackend/src/utils/logThrottle'

test('窗口内首条放行、后续静默', () => {
  const key = `t1-${Math.random()}`
  assert.equal(shouldLog(key, 60_000), true)
  assert.equal(shouldLog(key, 60_000), false)
  assert.equal(shouldLog(key, 60_000), false)
})

test('窗口过期重新放行（负窗口模拟过期）', () => {
  const key = `t2-${Math.random()}`
  assert.equal(shouldLog(key, 60_000), true)
  // windowMs=0 视为已过期（now - seen >= 0 恒真）
  assert.equal(shouldLog(key, 0), true)
})

test('不同 key 互不影响', () => {
  const base = `t3-${Math.random()}`
  assert.equal(shouldLog(base + ':a', 60_000), true)
  assert.equal(shouldLog(base + ':b', 60_000), true)
  assert.equal(shouldLog(base + ':a', 60_000), false)
  assert.equal(shouldLog(base + ':b', 60_000), false)
})

test('海量 key 不抛错（容量保护路径）', () => {
  const base = `t4-${Math.random()}`
  for (let i = 0; i < 2100; i++) shouldLog(base + ':' + i, 60_000)
  // 全部新 key 仍可放行（超限清理后）
  assert.equal(shouldLog(base + ':extra', 60_000), true)
})
