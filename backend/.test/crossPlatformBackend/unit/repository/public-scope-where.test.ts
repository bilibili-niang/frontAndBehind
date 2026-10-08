/**
 * buildPublicScopeWhere 公开口径单测（0928 洗刷上架口径演进配套；10-04 hasTree 生成列化对齐）
 *
 * 覆盖：
 *   - 默认三分支 Op.or：hasTree 生成列 / MAGNET 豁免 / 有条目边 EXISTS（0928 新增）
 *   - sourceType 白名单 + status=ONLINE 固定条件
 *   - extra 平键（ids/platform）展开进顶层、extra 自带 Op.and 保留合并
 *   - EXISTS literal 与 schema tableName 同步（share / share_item_map）
 *
 * 纯 where 组装断言，不连数据库（buildPublicScopeWhere 无 this 依赖）。
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { Op } from 'sequelize'
import ShareRepository from '@/repository/ShareRepository'
import { SHARE_STATUS } from '@/config/shareEnums'

const build = (extra?: Record<string | symbol, any>) =>
  ShareRepository.prototype.buildPublicScopeWhere.call(null, extra)

const literalText = (v: unknown): string => String((v as { val?: string })?.val ?? v)

test('默认口径：固定条件 + 三分支 Op.or（hasTree 生成列/MAGNET/有条目边）', () => {
  const where = build() as any
  assert.deepEqual(where.sourceType, { [Op.in]: ['crawl', 'import'] })
  assert.equal(where.status, SHARE_STATUS.ONLINE)

  const or = where[Op.or]
  assert.equal(or.length, 3)
  // 2026-10-04 HAS_TREE 生成列化：JSON 双判改为 hasTree STORED 列直判
  assert.match(literalText(or[0]), /`share`\.`hasTree` = 1/)
  assert.deepEqual(or[1], { platform: 'MAGNET' })
  assert.match(literalText(or[2]), /EXISTS \(SELECT 1 FROM share_item_map sm WHERE sm\.shareId = `share`\.`id` AND sm\.status = 0\)/)
})

test('extra 平键（ids/platform）展开进顶层，不覆盖 Op.or', () => {
  const where = build({ platform: 'QUARK', id: { [Op.in]: ['a', 'b'] } }) as any
  assert.equal(where.platform, 'QUARK')
  assert.deepEqual(where.id, { [Op.in]: ['a', 'b'] })
  assert.equal((where[Op.or] as unknown[]).length, 3)
})

test('extra 自带 Op.and 保留为数组合并', () => {
  const where = build({ [Op.and]: [{ viewCount: { [Op.gte]: 1 } }] }) as any
  assert.deepEqual(where[Op.and], [{ viewCount: { [Op.gte]: 1 } }])
  assert.equal((where[Op.and] as unknown[]).length, 1)
})

test('EXISTS literal 表名与 schema tableName 同步维护（漂移即失败）', () => {
  const or = (build() as any)[Op.or] as unknown[]
  const existsSql = literalText(or[2])
  assert.ok(existsSql.includes('share_item_map'), '子查询表名必须与 ShareItemMap tableName 一致')
  assert.ok(existsSql.includes('`share`.`id`'), '外层表名必须与 Share tableName 一致')
})
