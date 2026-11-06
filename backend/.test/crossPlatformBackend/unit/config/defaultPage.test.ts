/**
 * defaultPage 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * 默认页面自检清单的契约断言（枚举完整性）：
 * ① 非空数组且逐项具备 key/name/title 三字段；
 * ② key 全局唯一（自检 upsert 的幂等键）；
 * ③ name 与 title 一致（现状实现口径）；
 * ④ 核心页面存在性（home 等）与已知集合完整匹配（防误删）。
 *
 * 纯枚举文件，秒级零依赖；守卫兜底防回归。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/defaultPage.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPages } from '../../../../apps/crossPlatformBackend/src/config/defaultPage'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯枚举测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① defaultPages 非空且每项具备 key/name/title 字符串字段', () => {
  assert.ok(Array.isArray(defaultPages) && defaultPages.length > 0, '清单非空')
  for (const page of defaultPages) {
    assert.equal(typeof page.key, 'string')
    assert.ok(page.key.length > 0, `key 非空（${page.key}）`)
    assert.equal(typeof page.name, 'string')
    assert.ok(page.name.length > 0, `name 非空（${page.key}）`)
    assert.equal(typeof page.title, 'string')
    assert.ok(page.title.length > 0, `title 非空（${page.key}）`)
  }
})

test('② key 全局唯一（自检 upsert 幂等键）', () => {
  const keys = defaultPages.map((p) => p.key)
  assert.equal(new Set(keys).size, keys.length, `keys 应无重复，实际 ${keys.join(',')}`)
})

test('③ name 与 title 一致（现状实现口径）', () => {
  for (const page of defaultPages) {
    assert.equal(page.title, page.name, `${page.key} 的 title 应与 name 一致`)
  }
})

test('④ 已知页面集合完整匹配（防误删/防误增）', () => {
  const keys = defaultPages.map((p) => p.key).sort()
  assert.deepEqual(keys, [
    'cart',
    'category',
    'coffeeCommunity',
    'coffeeHome',
    'coffeeMine',
    'coffeeOrder',
    'coffeeWorkShop',
    'home',
    'profile'
  ])
})
