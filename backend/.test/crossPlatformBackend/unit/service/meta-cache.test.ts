import assert from 'node:assert/strict'
import test from 'node:test'
import { cacheTtlDeadline, metaCacheKeys } from '@/service/Share/MetaCacheService'

test('metaCacheKeys.query：trim + 小写 + 去所有空白（对齐 TmdbIngestService 查重口径）', () => {
  assert.equal(metaCacheKeys.query('电锯惊魂'), 'q:电锯惊魂')
  assert.equal(metaCacheKeys.query('  Saw  VI '), 'q:sawvi')
  assert.equal(metaCacheKeys.query('The Last of Us'), 'q:thelastofus')
  // 同名不同写法必须归一到同一键（否则缓存命中率腰斩）
  assert.equal(metaCacheKeys.query('  电锯惊魂  '), metaCacheKeys.query('电锯惊魂'))
  assert.equal(metaCacheKeys.query('Saw VI'), metaCacheKeys.query('saw  vi'))
})

test('metaCacheKeys.id：详情类键原样带外部 ID', () => {
  assert.equal(metaCacheKeys.id(603), 'id:603')
  assert.equal(metaCacheKeys.id('abc123'), 'id:abc123')
})

test('cacheTtlDeadline：30 天 TTL 基准（纯函数，sweepExpired 的删除条件）', () => {
  const now = new Date('2026-09-22T12:00:00.000Z')
  const deadline = cacheTtlDeadline(now)
  // 基准 = now - 30 天
  assert.equal(deadline.toISOString(), '2026-08-23T12:00:00.000Z')
  // 40 天前的行过期，20 天前的行新鲜（sweep 语义：retrievedAt < deadline 才删）
  const expired = new Date('2026-08-13T12:00:00.000Z')
  const fresh = new Date('2026-09-02T12:00:00.000Z')
  assert.ok(expired < deadline, '40 天前应过期')
  assert.ok(fresh >= deadline, '20 天前应保留')
  // 默认参数取当前时间
  const auto = cacheTtlDeadline()
  assert.ok(auto.getTime() <= Date.now() && auto.getTime() > Date.now() - 31 * 86400000)
})
