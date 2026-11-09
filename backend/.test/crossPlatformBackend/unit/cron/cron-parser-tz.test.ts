import test from 'node:test'
import assert from 'node:assert/strict'
import { getNextRun } from '@/cron/cronParser'

test('cron 时区：0 9,21 * * * 按北京时间解析（UTC 容器下 01:00/13:00 UTC 触发）', () => {
  // 2026-10-14 02:10 UTC（北京 10:10）→ 下一次应是北京 21:00 = 13:00 UTC
  const from = new Date('2026-10-14T02:10:00Z')
  const next = getNextRun('0 9,21 * * *', from)!
  assert.ok(next, '应能算出下次执行')
  assert.equal(next.toISOString(), '2026-10-14T13:00:00.000Z')
})

test('cron 时区：早于当日 9 点时当天北京 9 点触发', () => {
  // 2026-10-13 23:00 UTC（北京 10-14 07:00）→ 当天北京 9:00 = 01:00 UTC
  const next = getNextRun('0 9 * * *', new Date('2026-10-13T23:00:00Z'))!
  assert.equal(next.toISOString(), '2026-10-14T01:00:00.000Z')
})
