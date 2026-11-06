/**
 * integration：IllegalRequestRepository（illegal_request 非法请求日志，ToolRepository.ts）
 *
 * 覆盖（纯 BaseRepository 继承类，重点验证通用契约在本表的可用性）：
 *   ① CRUD 全链路（create→findById→update→deleteById）；
 *   ② findAll 条件查询（ip/path 字段）；
 *   ③ paginate 分页契约（含越界空页）。
 *
 * 运行：pnpm test:int（backend/apps/crossPlatformBackend 下）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op } from 'sequelize'
import log4js from 'log4js'
import { getSeq, withTransaction } from '../helpers/db'
import { illegalRequestRepository } from '../../../apps/crossPlatformBackend/src/repository/ToolRepository'

let seq: Awaited<ReturnType<typeof getSeq>>

before(async () => {
  seq = await getSeq()
})

after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

const uid = () => `t14d_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

test('① CRUD 全链路', async () => {
  await withTransaction(async () => {
    const created: any = await illegalRequestRepository.create({
      ip: '10.14.0.14',
      method: 'POST',
      path: `/t14d/${uid()}`,
      statusCode: 403,
      level: 'warn',
      reason: `fixtures 非法请求_${uid()}`,
      headers: '{"ua":"test"}',
      payload: '{"a":1}',
      userAgent: 't14d-agent'
    })
    assert.ok(created.id)

    const found = await illegalRequestRepository.findById(created.id)
    assert.equal(found?.ip, '10.14.0.14')
    assert.equal(found?.statusCode, 403)
    assert.equal(found?.level, 'warn')

    assert.equal(await illegalRequestRepository.update(created.id, { reason: '改后原因' }), 1)
    assert.equal((await illegalRequestRepository.findById(created.id))?.reason, '改后原因')

    assert.equal(await illegalRequestRepository.deleteById(created.id), 1)
    assert.equal(await illegalRequestRepository.findById(created.id), null)
    assert.equal(await illegalRequestRepository.deleteById(created.id), 0, '重复删除返回 0')
  })
})

test('② findAll 条件查询（ip/path）', async () => {
  const ip = `192.0.2.${Math.floor(Math.random() * 200) + 10}`
  await withTransaction(async () => {
    for (let i = 0; i < 3; i++) {
      await illegalRequestRepository.create({ ip, path: `/t14d/il/${uid()}`, reason: 'ip 批量' })
    }
    const rows = await illegalRequestRepository.findAll({ where: { ip } })
    assert.equal(rows.length, 3, '同 ip 三行应全部命中')
    assert.ok(rows.every((r: any) => String(r.path).startsWith('/t14d/il/')))

    assert.equal((await illegalRequestRepository.findAll({ where: { ip: '203.0.113.999' } })).length, 0)
  })
})

test('③ paginate 分页契约（含越界空页）', async () => {
  const reason = `fixtures 分页_${Date.now()}`
  await withTransaction(async () => {
    for (let i = 0; i < 3; i++) {
      await illegalRequestRepository.create({ ip: '10.14.0.15', path: `/t14d/pg/${i}`, reason })
    }
    const where = { reason }

    const page1 = await illegalRequestRepository.paginate({ current: 1, size: 2 }, { where })
    assert.equal(page1.total, 3)
    assert.equal(page1.pages, 2)
    assert.equal(page1.records.length, 2)

    const page2 = await illegalRequestRepository.paginate({ current: 2, size: 2 }, { where })
    assert.equal(page2.records.length, 1)

    const page99 = await illegalRequestRepository.paginate({ current: 99, size: 2 }, { where })
    assert.equal(page99.records.length, 0)
    assert.equal(page99.total, 3)
  })
})
