/**
 * http 层：ResumeDeliverController（投递追踪，2026-11-12 扩展⑧）
 *
 * 覆盖：①无 token → 401（list/create/update/delete 四路）；
 * ②admin 全链路：建简历→建投递(status=0)→列表联查 resumeTitle→改状态(status=2 追加 timeline)
 *   →status 筛选(命中/排除)→非法 status=9 → 400(zod)→挂不存在简历 → 404→删除→删后列表空
 *   →删后 update → 404→清理简历。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/resume-deliver.test.ts
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 投递四路无 token → 401', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).get('/api/resume/deliver/list'),
    request(app.callback()).post('/api/resume/deliver/create').send({ resumeId: fakeId('resume'), company: 'X' }),
    request(app.callback()).patch(`/api/resume/deliver/update/${fakeId('deliver')}`).send({ status: 1 }),
    request(app.callback()).delete(`/api/resume/deliver/delete/${fakeId('deliver')}`)
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 投递全链路：建→列→改状态→筛选→删除', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()

  // 建挂靠简历
  const mkResume = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ data: { basic: { name: '投递测试' } }, title: '投递链路测试简历' })
  assert.equal(mkResume.status, 200)
  assert.equal(mkResume.body.success, true, `建简历应成功：${mkResume.body.msg}`)
  const resumeId = String((mkResume.body.data as { id: string }).id)

  try {
    // 建投递
    const createRes = await request(app.callback())
      .post('/api/resume/deliver/create')
      .set(headers)
      .set('Accept', 'application/json')
      .send({ resumeId, company: '链路测试公司', position: 'QA' })
    assert.equal(createRes.status, 200)
    assertEnvelope(createRes.body)
    assert.equal(createRes.body.success, true, `建投递应成功：${createRes.body.msg}`)
    const record = createRes.body.data as { id: string; status: number; timeline: Array<{ action: string }> }
    assert.equal(record.status, 0, '初始状态应为 0 投递中')
    assert.equal(record.timeline?.length, 1, '初始 timeline 应 1 条')
    const deliverId = String(record.id)

    // 列表联查简历标题
    const listRes = await request(app.callback())
      .get('/api/resume/deliver/list?current=1&size=10')
      .set(headers)
      .set('Accept', 'application/json')
    assert.equal(listRes.body.success, true, `列表应成功：${listRes.body.msg}`)
    const found = (listRes.body.data.records as Array<Record<string, unknown>>).find(r => String(r.id) === deliverId)
    assert.ok(found, '新投递应出现在列表')
    assert.equal(found?.company, '链路测试公司')
    assert.equal(found?.resumeTitle, '投递链路测试简历', 'resumeTitle 应联查简历标题')
    assert.equal(found?.statusLabel, '投递中')

    // 改状态 0 → 2，timeline 追加
    const updRes = await request(app.callback())
      .patch(`/api/resume/deliver/update/${deliverId}`)
      .set(headers)
      .set('Accept', 'application/json')
      .send({ status: 2 })
    assert.equal(updRes.body.success, true, `改状态应成功：${updRes.body.msg}`)
    const updated = updRes.body.data as { status: number; timeline: Array<{ action: string }> }
    assert.equal(updated.status, 2)
    assert.equal(updated.timeline.length, 2, 'timeline 应追加为 2 条')
    assert.ok(updated.timeline[1].action.includes('约面'), '最后一条 timeline 应含「约面」')

    // status 筛选：命中
    const hitRes = await request(app.callback())
      .get('/api/resume/deliver/list?current=1&size=10&status=2')
      .set(headers)
      .set('Accept', 'application/json')
    assert.equal(hitRes.body.success, true)
    const hitIds = (hitRes.body.data.records as Array<{ id: string }>).map(r => String(r.id))
    assert.ok(hitIds.includes(deliverId), 'status=2 筛选应命中')
    assert.equal(hitRes.body.data.total >= 1, true)

    // status 筛选：排除（status=3 无此记录）——严格断言不得出现
    const missRes = await request(app.callback())
      .get('/api/resume/deliver/list?current=1&size=10&status=3')
      .set(headers)
      .set('Accept', 'application/json')
    assert.equal(missRes.body.success, true)
    const missIds = (missRes.body.data.records as Array<{ id: string }>).map(r => String(r.id))
    assert.ok(!missIds.includes(deliverId), 'status=3 筛选不得出现该记录')

    // 非法 status=9 → 400 zod
    const badRes = await request(app.callback())
      .patch(`/api/resume/deliver/update/${deliverId}`)
      .set(headers)
      .set('Accept', 'application/json')
      .send({ status: 9 })
    assertZodFail(badRes)

    // 挂不存在简历 → 404 契约
    const missingRes = await request(app.callback())
      .post('/api/resume/deliver/create')
      .set(headers)
      .set('Accept', 'application/json')
      .send({ resumeId: fakeId('resume'), company: 'X' })
    assert.equal(missingRes.status, 200, 'HTTP 应 200（业务码 404 契约）')
    assert.equal(missingRes.body.success, false)
    assert.equal(missingRes.body.code, 404, `业务码应 404，实际 ${missingRes.body.code}`)

    // 删除
    const delRes = await request(app.callback())
      .delete(`/api/resume/deliver/delete/${deliverId}`)
      .set(headers)
      .set('Accept', 'application/json')
    assert.equal(delRes.body.success, true, `删除应成功：${delRes.body.msg}`)

    // 删后列表不含该记录
    const afterRes = await request(app.callback())
      .get('/api/resume/deliver/list?current=1&size=10')
      .set(headers)
      .set('Accept', 'application/json')
    const afterIds = (afterRes.body.data.records as Array<{ id: string }>).map(r => String(r.id))
    assert.ok(!afterIds.includes(deliverId), '删除后列表不得出现该记录')

    // 删后 update → 404 契约
    const updAfter = await request(app.callback())
      .patch(`/api/resume/deliver/update/${deliverId}`)
      .set(headers)
      .set('Accept', 'application/json')
      .send({ status: 1 })
    assert.equal(updAfter.body.success, false)
    assert.equal(updAfter.body.code, 404, '删后更新应业务 404')
  } finally {
    await request(app.callback()).delete(`/api/resume/delete/${resumeId}`).set(headers)
  }
})
