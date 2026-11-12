/**
 * http 层：Resume controller（Resume/index.ts 管理 + ResumeAiController）
 *
 * 覆盖：①简历管理组无 token → 401（create/list/detail/update/delete）；
 * ②JWT 组 admin 头 → 200（list/detail 假 ID）；③POST /resume/create 缺参 → 400（zod 拒绝）；
 * ④POST /resume-ai/summary/:id 无 token → 401（AI 触发型，仅测 401 分支）。
 * 2026-11-12 归属越权修复补：⑥create 携带他人 userId 仍归属 token 用户；
 * ⑦update 携带 userId 字段被忽略（白名单 data/img/title）；⑧list size=9999 截断为 100。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/resume.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, fakeId, FAKE_NUMERIC_ID, assertEnvelope, assertZodFail, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 简历管理组无 token → 401（create/list/detail/update/delete）', async () => {
  const app = await buildApp()
  const cases = [
    request(app.callback()).post('/api/resume/create').send({ userId: 't14d_user', data: {} }),
    request(app.callback()).get('/api/resume/list'),
    request(app.callback()).get(`/api/resume/detail/${FAKE_NUMERIC_ID}`),
    request(app.callback()).put(`/api/resume/update/${FAKE_NUMERIC_ID}`).send({}),
    request(app.callback()).delete(`/api/resume/delete/${FAKE_NUMERIC_ID}`)
  ]
  for (const req of cases) {
    const res = await req.set('Accept', 'application/json')
    assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头 GET /resume/list → 200 分页契约', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/resume/list?current=1&size=10')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
  assert.equal(res.body.success, true, `简历列表应成功：${res.body.msg}`)
})

test('③ admin 头 POST /resume/create 缺参 → 400（zod 拒绝形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/resume/create')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')
    .send({})

  assertZodFail(res)
})

test('④ admin 头 GET /resume/detail/:id 假 ID → 非 5xx（查无形态）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/resume/detail/${fakeId('resume')}`)
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `假 ID 详情不应 5xx，实际 ${res.status}`)
})

test('⑤ POST /resume-ai/summary/:id 无 token → 401（AI 触发型只测 401 分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post(`/api/resume-ai/summary/${FAKE_NUMERIC_ID}`)
    .set('Accept', 'application/json')
    .send({})

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('⑥ 归属越权防护：create 携带他人 userId 仍归属 token 用户', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()

  const createRes = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ userId: 'attacker-target-user', data: { content: {} }, title: '越权测试' })

  assert.equal(createRes.status, 200, `创建应成功，实际 ${createRes.status}`)
  assert.equal(createRes.body.success, true, `创建应成功：${createRes.body.msg}`)
  const created = createRes.body.data as { id: number | string; userId: string }
  assert.ok(created?.id, '应返回创建的简历 id')
  assert.notEqual(String(created.userId), 'attacker-target-user', '归属不得取请求体 userId')

  // 列表按 token 归属查询：能查到即证明归属为 token 用户
  const listRes = await request(app.callback())
    .get('/api/resume/list?current=1&size=100')
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(listRes.body.success, true, `列表应成功：${listRes.body.msg}`)
  const ids = ((listRes.body.data?.records || []) as Array<{ id: number | string }>).map((r) => String(r.id))
  assert.ok(ids.includes(String(created.id)), '创建的简历应出现在 token 用户的列表中')

  await request(app.callback()).delete(`/api/resume/delete/${created.id}`).set(headers)
})

test('⑦ update 携带 userId 字段被忽略（白名单 data/img/title）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()

  const createRes = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ data: {}, title: '白名单测试' })
  assert.equal(createRes.body.success, true, `创建应成功：${createRes.body.msg}`)
  const id = (createRes.body.data as { id: number | string }).id

  const updateRes = await request(app.callback())
    .put(`/api/resume/update/${id}`)
    .set(headers)
    .set('Accept', 'application/json')
    .send({ userId: 'someone-else', title: '改后标题' })
  assert.equal(updateRes.status, 200, `更新应 200，实际 ${updateRes.status}`)
  assert.equal(updateRes.body.success, true, `更新应成功：${updateRes.body.msg}`)
  assert.equal(updateRes.body.data?.title, '改后标题', '白名单字段 title 应生效')
  assert.notEqual(String(updateRes.body.data?.userId), 'someone-else', '注入的 userId 应被忽略')

  await request(app.callback()).delete(`/api/resume/delete/${id}`).set(headers)
})

test('⑧ list size=9999 截断为 100', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get('/api/resume/list?current=1&size=9999')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.equal(res.body.success, true, `列表应成功：${res.body.msg}`)
  assert.ok((res.body.data?.size ?? 0) <= 100, `size 应截断 <=100，实际 ${res.body.data?.size}`)
})

test('⑨ share-toggle 无 token → 401（2026-11-12 扩展①公开分享）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .patch(`/api/resume/share-toggle/${FAKE_NUMERIC_ID}`)
    .set('Accept', 'application/json')
    .send({ isPublic: 1 })

  assert.equal(res.status, 401, `无 token 应 401，实际 ${res.status}`)
})

test('⑩ share-toggle 假 ID → 非 5xx 查无形态；非法 isPublic → 400', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()

  const bad = await request(app.callback())
    .patch(`/api/resume/share-toggle/${FAKE_NUMERIC_ID}`)
    .set(headers)
    .set('Accept', 'application/json')
    .send({ isPublic: 2 })
  assertZodFail(bad)

  const missing = await request(app.callback())
    .patch(`/api/resume/share-toggle/${fakeId('resume')}`)
    .set(headers)
    .set('Accept', 'application/json')
    .send({ isPublic: 1 })
  assert.ok(missing.status < 500, `假 ID 不应 5xx，实际 ${missing.status}`)
  assert.equal(missing.body.success, false, '假 ID 应查无失败')
})

test('⑪ polish 缺 text → 400；空 text 拒绝（2026-11-12 扩展②，不实际调 LLM）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()

  // 缺 text：zod 拒绝（校验先于鉴权与 LLM 调用，不会触发外部请求）
  const noText = await request(app.callback())
    .post('/api/resume-ai/polish')
    .set(headers)
    .set('Accept', 'application/json')
    .send({})
  assertZodFail(noText)

  // 仅空白字符：zod trim 后 min(1) 拒绝
  const blank = await request(app.callback())
    .post('/api/resume-ai/polish')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ text: '   ' })
  assertZodFail(blank)
})

test('⑫ copy 深拷贝 + 副本命名；rename 生效；keyword 过滤（2026-11-12 扩展④）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const uniqueTag = `kwtest_${Date.now().toString(36)}`

  // 建源简历（标题带唯一标记，避免同库其他数据干扰 keyword 断言）
  const createRes = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ data: { content: {} }, title: `${uniqueTag}_源简历` })
  assert.equal(createRes.body.success, true, `创建应成功：${createRes.body.msg}`)
  const id = String((createRes.body.data as any).id)

  // copy → 副本命名 "<原标题> 副本"，id 与源不同
  const copyRes = await request(app.callback())
    .post(`/api/resume/copy/${id}`)
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(copyRes.body.success, true, `复制应成功：${copyRes.body.msg}`)
  const copyId = String((copyRes.body.data as any).id)
  assert.notEqual(copyId, id, '副本 id 应不同于源')
  assert.equal((copyRes.body.data as any).title, `${uniqueTag}_源简历 副本`, '副本应命名 "<原标题> 副本"')

  // rename → 生效
  const renameRes = await request(app.callback())
    .patch(`/api/resume/rename/${id}`)
    .set(headers)
    .set('Accept', 'application/json')
    .send({ title: `${uniqueTag}_改名后` })
  assert.equal(renameRes.body.success, true, `重命名应成功：${renameRes.body.msg}`)
  assert.equal((renameRes.body.data as any).title, `${uniqueTag}_改名后`, '重命名应返回新标题')

  // keyword 过滤：命中改名后的标题；不带该标记的其他行不得出现（严格断言防恒真）
  const listRes = await request(app.callback())
    .get(`/api/resume/list?current=1&size=100&keyword=${encodeURIComponent(`${uniqueTag}_改名后`)}`)
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(listRes.body.success, true, `搜索列表应成功：${listRes.body.msg}`)
  const records = (listRes.body.data?.records || []) as Array<{ id: number | string; title: string }>
  assert.ok(records.some(r => String(r.id) === id && r.title === `${uniqueTag}_改名后`), '搜索应命中改名后的源简历')
  assert.ok(records.every(r => String(r.title).includes(uniqueTag)), `keyword 过滤应排除无关行，实际返回 ${records.length} 条`)

  // keyword 空串不过滤（全量）
  const allRes = await request(app.callback())
    .get('/api/resume/list?current=1&size=100&keyword=')
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(allRes.body.success, true, '空 keyword 应全量返回')

  // 清理：删源与副本
  await request(app.callback()).delete(`/api/resume/delete/${id}`).set(headers)
  await request(app.callback()).delete(`/api/resume/delete/${copyId}`).set(headers)
})

test('⑬ lang 多语言：create 带 lang=en 落库、默认 zh、copy 继承、list lang 筛选严格断言（2026-11-12 扩展⑨）', async () => {
  const app = await buildApp()
  const headers = await adminAuthHeaders()
  const uniqueTag = `langtest_${Date.now().toString(36)}`

  // 默认创建 → lang=zh（列默认）
  const zhRes = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ data: { content: {} }, title: `${uniqueTag}_中文` })
  assert.equal(zhRes.body.success, true, `默认创建应成功：${zhRes.body.msg}`)
  const zhId = String((zhRes.body.data as any).id)
  assert.equal((zhRes.body.data as any).lang, 'zh', '默认 lang 应为 zh')

  // 创建带 lang=en → 落库
  const enRes = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ data: { content: {} }, title: `${uniqueTag}_english`, lang: 'en' })
  assert.equal(enRes.body.success, true, `en 创建应成功：${enRes.body.msg}`)
  const enId = String((enRes.body.data as any).id)
  assert.equal((enRes.body.data as any).lang, 'en', 'lang=en 应落库')

  // 非法 lang=fr → zod 400
  const frRes = await request(app.callback())
    .post('/api/resume/create')
    .set(headers)
    .set('Accept', 'application/json')
    .send({ data: { content: {} }, title: `${uniqueTag}_fr`, lang: 'fr' })
  assertZodFail(frRes)

  // copy en 简历 → 副本继承 en
  const copyRes = await request(app.callback())
    .post(`/api/resume/copy/${enId}`)
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(copyRes.body.success, true, `复制应成功：${copyRes.body.msg}`)
  const copyId = String((copyRes.body.data as any).id)
  assert.equal((copyRes.body.data as any).lang, 'en', '副本应继承源 lang=en')

  // list lang=en 筛选：命中 en 记录；zh 记录不得出现（严格断言防恒真）
  const enList = await request(app.callback())
    .get('/api/resume/list?current=1&size=100&lang=en')
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(enList.body.success, true, `lang=en 列表应成功：${enList.body.msg}`)
  const enRecords = (enList.body.data?.records || []) as Array<{ id: number | string; lang: string }>
  assert.ok(enRecords.some(r => String(r.id) === enId), 'lang=en 筛选应命中 en 简历')
  assert.ok(enRecords.every(r => r.lang === 'en'), `lang=en 筛选不得混入非 en 行，实际 ${enRecords.length} 条`)

  // list lang=zh 筛选：zh 记录出现、en 记录不出现
  const zhList = await request(app.callback())
    .get('/api/resume/list?current=1&size=100&lang=zh')
    .set(headers)
    .set('Accept', 'application/json')
  assert.equal(zhList.body.success, true, `lang=zh 列表应成功：${zhList.body.msg}`)
  const zhRecords = (zhList.body.data?.records || []) as Array<{ id: number | string; lang: string }>
  assert.ok(zhRecords.some(r => String(r.id) === zhId), 'lang=zh 筛选应命中默认 zh 简历')
  assert.ok(zhRecords.every(r => r.lang !== 'en'), 'lang=zh 筛选不得混入 en 行')

  // 清理
  await request(app.callback()).delete(`/api/resume/delete/${zhId}`).set(headers)
  await request(app.callback()).delete(`/api/resume/delete/${enId}`).set(headers)
  await request(app.callback()).delete(`/api/resume/delete/${copyId}`).set(headers)
})
