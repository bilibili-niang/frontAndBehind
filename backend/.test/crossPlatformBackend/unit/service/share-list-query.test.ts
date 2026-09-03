import assert from 'node:assert/strict'
import test from 'node:test'
import { Op } from 'sequelize'
import { SHARE_SOURCE_TYPE, SHARE_STATUS } from '@/config/shareEnums'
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

test('分享列表空筛选使用在线爬取默认条件并保留关键词', () => {
  const where = buildShareListWhere({ keyword: '  纸钞屋  ' })

  assert.equal(where.status, SHARE_STATUS.ONLINE)
  assert.equal(where.sourceType, SHARE_SOURCE_TYPE.CRAWL)
  assert.deepEqual(where.title, { [Op.like]: '%纸钞屋%' })
})
