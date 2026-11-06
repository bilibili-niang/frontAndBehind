/**
 * swagger 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * swaggerSpec 结构冒烟（spec 结构断言）：
 * ① basePath='/api'（Swagger 2.0 兼容字段，全路径统一前缀）；
 * ② servers[0].url='/api'（OpenAPI 3 兼容字段，文档 UI Servers 展示）；
 * ③ info 契约：title 来自 PROJECT_NAME env（缺省 undefined 不炸）、version 固定 'v1.0'；
 * ④ spec 顶层无契约外漂移键（防误删/误增结构）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/swagger.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { swaggerSpec } from '../../../../apps/crossPlatformBackend/src/config/swagger'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：纯结构测试，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

test("① basePath 固定 '/api'（Swagger 2.0 兼容统一前缀）", () => {
  assert.equal(swaggerSpec.basePath, '/api')
})

test("② servers[0] 展示 '/api' 前缀及说明", () => {
  assert.ok(Array.isArray(swaggerSpec.servers) && swaggerSpec.servers.length > 0, 'servers 非空')
  assert.equal(swaggerSpec.servers[0].url, '/api')
  assert.ok(typeof swaggerSpec.servers[0].description === 'string')
  assert.ok(swaggerSpec.servers[0].description.length > 0)
})

test('③ info 契约：version 固定 v1.0；title 取 PROJECT_NAME（缺省 undefined 不炸）', () => {
  assert.equal(swaggerSpec.info.version, 'v1.0')
  // dotenv -e .env.development 通常注入 PROJECT_NAME；无论有无，不得为空串
  if (swaggerSpec.info.title !== undefined) {
    assert.ok(String(swaggerSpec.info.title).length > 0, 'title 存在时非空')
  }
})

test('④ spec 顶层结构无契约外漂移键', () => {
  assert.deepEqual(Object.keys(swaggerSpec).sort(), ['basePath', 'info', 'servers'])
})
