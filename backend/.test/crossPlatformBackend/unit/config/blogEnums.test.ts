/**
 * blogEnums 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * 博客分类字典（枚举完整性/映射关系断言）：
 * ① BLOG_CATEGORIES 契约结构（key/name 齐备、key 唯一）；
 * ② BLOG_CATEGORY_KEYS 与契约派生一致；
 * ③ blogCategoryName：已知 key 映射 / 未知 key 与空值返回空串；
 * ④ isBlogCategory：白名单守卫（null/undefined/空串/未知串 false，合法 key true）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/blogEnums.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  BLOG_CATEGORIES,
  BLOG_CATEGORY_KEYS,
  blogCategoryName,
  isBlogCategory
} from '../../../../apps/crossPlatformBackend/src/config/blogEnums'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯枚举测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test('① BLOG_CATEGORIES 契约结构：非空、每项 key/name 齐备、key 唯一', () => {
  assert.ok(Array.isArray(BLOG_CATEGORIES) && BLOG_CATEGORIES.length > 0, '分类字典非空')
  const keys: string[] = []
  for (const cat of BLOG_CATEGORIES) {
    assert.equal(typeof cat.key, 'string')
    assert.ok(cat.key.length > 0, '分类 key 非空')
    assert.equal(typeof cat.name, 'string')
    assert.ok(cat.name.length > 0, `分类 ${cat.key} 的 name 非空`)
    keys.push(cat.key)
  }
  assert.equal(new Set(keys).size, keys.length, '分类 key 不得重复')
})

test('② BLOG_CATEGORY_KEYS 与契约真源派生一致', () => {
  assert.deepEqual(BLOG_CATEGORY_KEYS, BLOG_CATEGORIES.map((c) => c.key))
  assert.ok(BLOG_CATEGORY_KEYS.length > 0)
})

test('③ blogCategoryName：已知 key 命中映射；未知/空值返回空串', () => {
  const first = BLOG_CATEGORIES[0]
  assert.equal(blogCategoryName(first.key), first.name, '已知 key 映射到自身 name')
  assert.equal(blogCategoryName('__not_a_category__'), '', '未知 key 返回空串')
  assert.equal(blogCategoryName(null), '')
  assert.equal(blogCategoryName(undefined), '')
  assert.equal(blogCategoryName(''), '')
})

test('④ isBlogCategory：白名单守卫边界（合法 key true，其余全 false）', () => {
  for (const key of BLOG_CATEGORY_KEYS) {
    assert.equal(isBlogCategory(key), true, `合法分类 ${key} 应通过`)
  }
  assert.equal(isBlogCategory('__not_a_category__'), false, '未知串拒绝')
  assert.equal(isBlogCategory(''), false, '空串拒绝')
  assert.equal(isBlogCategory(null), false, 'null 拒绝')
  assert.equal(isBlogCategory(undefined), false, 'undefined 拒绝')
})
