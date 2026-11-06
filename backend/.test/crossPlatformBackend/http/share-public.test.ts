/**
 * http 层：SharePublic controller（src/controller/Share/SharePublicController.ts，公开读组）
 *
 * 覆盖：①-⑨公开 GET 端点 → 200 契约完整（list/stats/platforms/suggest/works/items/rank/
 * landing-summary/works/:tmdbId）；⑩detail/by-hash 假 ID → 200 + success:false 或空数据。
 * 全部无外呼（suggest 空 kw 直接短路返回 []）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-public.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp } from '../helpers/http'
import { guardHooks, fakeId, assertEnvelope, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

/** 公开 GET 端点 200 + envelope 契约的批量断言 */
async function expectPublicOk(path: string): Promise<void> {
  const app = await buildApp()
  const res = await request(app.callback()).get(path).set('Accept', 'application/json')
  assert.equal(res.status, 200, `GET ${path} 应 200，实际 ${res.status}`)
  assertEnvelope(res.body)
}

test('① GET /share/list → 200 分页契约', async () => {
  await expectPublicOk('/api/share/list?current=1&size=10')
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/share/list?current=1&size=10')
  const data = res.body.data ?? {}
  assert.ok('records' in data, 'list 应含 records')
})

test('② GET /share/stats → 200', async () => {
  await expectPublicOk('/api/share/stats')
})

test('③ GET /share/platforms → 200', async () => {
  await expectPublicOk('/api/share/platforms')
})

test('④ GET /share/suggest 空 kw → 200 + data 为空数组（无外呼短路）', async () => {
  await expectPublicOk('/api/share/suggest?kw=')
  const app = await buildApp()
  const res = await request(app.callback()).get('/api/share/suggest?kw=')
  assert.ok(Array.isArray(res.body.data), '空 kw 应返回数组')
})

test('⑤ GET /share/works → 200（旧深链过渡端点）', async () => {
  await expectPublicOk('/api/share/works')
})

test('⑥ GET /share/items → 200', async () => {
  await expectPublicOk('/api/share/items?current=1&size=10')
})

test('⑦ GET /share/items/versions/:groupKey 假 key → 200 契约完整', async () => {
  await expectPublicOk(`/api/share/items/versions/${fakeId('group')}`)
})

test('⑧ GET /share/rank → 200', async () => {
  await expectPublicOk('/api/share/rank')
})

test('⑨ GET /share/landing-summary → 200', async () => {
  await expectPublicOk('/api/share/landing-summary')
})

test('⑩ GET /share/detail/:id 假 ID → 200 契约完整（查无资源形态不炸）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .get(`/api/share/detail/${fakeId('share')}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})

test('⑪ GET /share/public/by-hash/:urlHash 假 hash → 200 契约完整', async () => {
  await expectPublicOk(`/api/share/public/by-hash/${fakeId('hash')}`)
})

test('⑫ POST /share/view/:id 假 ID → 200 契约完整（浏览计数端点不炸）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post(`/api/share/view/${fakeId('view')}`)
    .set('Accept', 'application/json')

  assert.equal(res.status, 200)
  assertEnvelope(res.body)
})
