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
