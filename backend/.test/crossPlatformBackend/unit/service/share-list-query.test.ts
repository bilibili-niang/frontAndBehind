import assert from 'node:assert/strict'
import test from 'node:test'
import { Op } from 'sequelize'
import { SHARE_SOURCE_TYPE, PUBLIC_SOURCE_TYPES, SHARE_STATUS } from '@/config/shareEnums'
import { buildShareListWhere } from '@/service/Share/ShareService/query'

test('分享列表按运营状态、链接状态和来源类型同时筛选', () => {
  const where = buildShareListWhere({
    status: SHARE_STATUS.ONLINE,
    linkStatus: 1,
    sourceType: SHARE_SOURCE_TYPE.CRAWL
  })

  assert.equal(where.status, SHARE_STATUS.ONLINE)
  assert.equal(where.linkStatus, 1)
  assert.equal(where.sourceType, SHARE_SOURCE_TYPE.CRAWL)
})

test('分享列表空筛选不默认状态（管理端可见下架）+ 关键词中英双字段', () => {
  const where = buildShareListWhere({ keyword: '  纸钞屋  ' })

  // status 仅显式传入才过滤——默认 ONLINE 曾致管理端下架资源从列表消失（历史 bug，此断言为回归守卫）
  assert.equal(where.status, undefined)
  // sourceType 默认内容资源口径（crawl+import，0923 excel 收录后导入行管理端可见）
  assert.deepEqual(where.sourceType, { [Op.in]: [...PUBLIC_SOURCE_TYPES] })
  // R6：关键词同时 LIKE 中文标题与 TMDB 外文原名（ORM 参数化）
  assert.deepEqual(where[Op.or], [
    { title: { [Op.like]: '%纸钞屋%' } },
    { 'tmdbMeta.originalTitle': { [Op.like]: '%纸钞屋%' } }
  ])
})

test('删除状态筛选走 deletedAt 维度（status=2 死枚举的进阶替代）', () => {
  // deleted=true → 仅软删行（deletedAt 非空）
  const deletedOnly = buildShareListWhere({ deleted: true })
  assert.deepEqual(deletedOnly.deletedAt, { [Op.not]: null })

  // deleted=false → 仅未删行（deletedAt 为空）
  const aliveOnly = buildShareListWhere({ deleted: false })
  assert.deepEqual(aliveOnly.deletedAt, { [Op.is]: null })

  // 不传 → 不过滤（与现状一致）
  const noFilter = buildShareListWhere({})
  assert.equal(noFilter.deletedAt, undefined)

  // 与 status 正交可叠加：软删行 status 保持删除前的值，筛「已下架 + 已删除」同时生效
  const combined = buildShareListWhere({ status: SHARE_STATUS.OFFLINE, deleted: true })
  assert.equal(combined.status, SHARE_STATUS.OFFLINE)
  assert.deepEqual(combined.deletedAt, { [Op.not]: null })
})
