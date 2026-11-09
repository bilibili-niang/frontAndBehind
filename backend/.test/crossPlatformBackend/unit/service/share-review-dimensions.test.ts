/**
 * ShareReviewService 维度定义单测（2026-10-14 工程化优化 C1）
 * 运行：cd backend/apps/crossPlatformBackend && pnpm exec cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/share-review-dimensions.test.ts
 */
import test from 'node:test'
import assert from 'node:assert/strict'

// 纯模块（无 ORM 模型依赖），tsx 可直接加载（@/ 别名走 app tsconfig paths）
import { dimensionWhere, isRecycledDimension, isReviewDimension, REVIEW_DIMENSIONS } from '@/service/Share/ShareReviewService/dimensions.js'
import { LINK_STATUS } from '@/config/shareEnums.js'

/** sequelize 的 Op 是普通 Symbol（非全局注册），测试文件无法 import 'sequelize'——从对象上取 */
const firstSymbolDesc = (obj: object): string | undefined =>
  Object.getOwnPropertySymbols(obj).map(s => String(s))[0]

/** literal 结果的 SQL 文本（sequelize v6 的 literal 对象带 val 字段） */
const literalSql = (l: any) => String(l?.val ?? l)

test('维度白名单：四维度合法，其他非法', () => {
  assert.deepEqual([...REVIEW_DIMENSIONS], ['invalid', 'invalidNoTree', 'noTree', 'recycled'])
  for (const d of REVIEW_DIMENSIONS) assert.equal(isReviewDimension(d), true)
  assert.equal(isReviewDimension('unknown'), false)
  assert.equal(isReviewDimension(''), false)
})

test('invalid：活行确定性失效（linkStatus=2，无 hasTree 条件）', () => {
  const where = dimensionWhere('invalid') as any
  assert.equal(where.linkStatus, LINK_STATUS.INVALID)
  assert.equal(Object.getOwnPropertySymbols(where).length, 0)
  assert.equal(where.deletedAt, undefined)
})

test('invalidNoTree：失效 + hasTree=0 生成列 literal', () => {
  const where = dimensionWhere('invalidNoTree') as any
  assert.equal(where.linkStatus, LINK_STATUS.INVALID)
  assert.equal(firstSymbolDesc(where), 'Symbol(and)')
  const and = where[Object.getOwnPropertySymbols(where)[0]] as any[]
  assert.equal(Array.isArray(and), true)
  assert.equal(and.length, 1)
  // literal 语义为 hasTree=0（生成列口径见迁移 2026-10-08-001）
  assert.equal(literalSql(and[0]), '`share`.`hasTree` = 0')
})

test('noTree：仅 hasTree=0（参考维度，不筛 linkStatus）', () => {
  const where = dimensionWhere('noTree') as any
  assert.equal(where.linkStatus, undefined)
  assert.equal(literalSql(where[Object.getOwnPropertySymbols(where)[0]][0]), '`share`.`hasTree` = 0')
})

test('recycled：失效 + 已软删（deletedAt 非空）', () => {
  const where = dimensionWhere('recycled') as any
  assert.equal(where.linkStatus, LINK_STATUS.INVALID)
  assert.equal(firstSymbolDesc(where.deletedAt), 'Symbol(ne)')
  assert.equal(where.deletedAt[Object.getOwnPropertySymbols(where.deletedAt)[0]], null)
})

test('isRecycledDimension：仅 recycled 需 paranoid:false', () => {
  assert.equal(isRecycledDimension('recycled'), true)
  assert.equal(isRecycledDimension('invalid'), false)
  assert.equal(isRecycledDimension('invalidNoTree'), false)
  assert.equal(isRecycledDimension('noTree'), false)
})
