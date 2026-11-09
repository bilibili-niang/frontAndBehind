/**
 * http 层：ShareExcelImportController（src/controller/Share/ShareExcelImportController.ts）
 *
 * 覆盖：①两个端点无 token → 401（preview/import）；②admin 头无文件 → 非 5xx
 * （multipart 校验分支，绝不真实导入）。真实 Excel 导入成功分支列入跳过清单。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:http（单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test --test-concurrency=2 ../../.test/crossPlatformBackend/http/share-excel-import.test.ts）
 */
import { test, before, after } from 'node:test'
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../helpers/http'
import { guardHooks, assert } from './_shared'

const hooks = guardHooks()
before(hooks.onBefore)
after(hooks.onAfter)

test('① 两个端点无 token → 401', async () => {
  const app = await buildApp()
  for (const p of ['/api/admin/share/import/excel/preview', '/api/admin/share/import/excel']) {
    // @body(z.object({})) 在无 body 时会先返回 400，补空 JSON 才能进入鉴权分支
    const res = await request(app.callback()).post(p).set('Accept', 'application/json').send({})
    assert.equal(res.status, 401, `POST ${p} 无 token 应 401，实际 ${res.status}`)
  }
})

test('② admin 头无文件 preview → 非 5xx（multipart 校验分支）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/admin/share/import/excel/preview')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `无文件 preview 不应 5xx，实际 ${res.status}`)
})

test('③ admin 头无文件 import → 非 5xx（不真实导入）', async () => {
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/admin/share/import/excel')
    .set(await adminAuthHeaders())
    .set('Accept', 'application/json')

  assert.ok(res.status < 500, `无文件 import 不应 5xx，实际 ${res.status}`)
})
