/**
 * TG 镜像基址 fail fast 单测（P0-1 方案 §1.3）
 *
 * 覆盖：
 *   ① 合法：t.me 官方（dev）/ *.fight4beauty.com 反代（生产）/ 带尾斜杠
 *   ② 非法：缺失、空串、http 明文、非白名单域名、带 path/query（防基址注入）
 *   ③ loadMirrorBase 从 cron_config 读取，缺失哨兵 → BusinessError（不静默回退）
 *
 * 运行：tsx --test ../../.test/crossPlatformBackend/unit/service/mirror-config-failfast.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  validateMirrorBase,
  loadMirrorBase,
  MIRROR_CONFIG_KEY,
  MIRROR_DEV_VALUE
} from '../../../../apps/crossPlatformBackend/src/service/PanCrawl/search/mirrorConfig'
import { BusinessError } from '@behind/utils'
import CronConfigRepository from '../../../../apps/crossPlatformBackend/src/repository/CronConfigRepository'

test('合法基址：t.me 官方 / fight4beauty 反代 / 去尾斜杠', () => {
  assert.equal(validateMirrorBase('https://t.me'), MIRROR_DEV_VALUE)
  assert.equal(validateMirrorBase('https://tg.fight4beauty.com/'), 'https://tg.fight4beauty.com')
  assert.equal(validateMirrorBase('  https://tg.fight4beauty.com  '), 'https://tg.fight4beauty.com')
})

test('非法基址一律 BusinessError（缺失/空/明文 http/非白名单域名）', () => {
  for (const bad of [undefined, null, '', '   ', 'http://t.me', 'https://evil.com', 'not-a-url', 123]) {
    assert.throws(() => validateMirrorBase(bad), BusinessError, `应拒绝: ${String(bad)}`)
  }
})

test('带 path/query 的基址被拒绝（防基址注入导致签名 path 错位）', () => {
  assert.throws(() => validateMirrorBase('https://tg.fight4beauty.com/s/x'), BusinessError)
  assert.throws(() => validateMirrorBase('https://tg.fight4beauty.com?x=1'), BusinessError)
})

test('loadMirrorBase：配置缺失 → BusinessError（无静默回退）', async () => {
  const original = CronConfigRepository.prototype.getJson
  CronConfigRepository.prototype.getJson = (async <T>(_key: string, defaultValue: T): Promise<T> => defaultValue) as typeof CronConfigRepository.prototype.getJson
  try {
    await assert.rejects(() => loadMirrorBase(), (e: unknown) => {
      assert.ok(e instanceof BusinessError)
      assert.match(e.message, /telegramChannelMirror/)
      assert.match(e.message, /显式配置/)
      return true
    })
  } finally {
    CronConfigRepository.prototype.getJson = original
  }
})

test('loadMirrorBase：合法配置正常返回', async () => {
  const original = CronConfigRepository.prototype.getJson
  CronConfigRepository.prototype.getJson = (async <T>(key: string, _defaultValue: T): Promise<T> => {
    assert.equal(key, MIRROR_CONFIG_KEY)
    return 'https://tg.fight4beauty.com' as T
  }) as typeof CronConfigRepository.prototype.getJson
  try {
    assert.equal(await loadMirrorBase(), 'https://tg.fight4beauty.com')
  } finally {
    CronConfigRepository.prototype.getJson = original
  }
})
