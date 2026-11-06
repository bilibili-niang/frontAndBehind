/**
 * log4j 单测（Wave2 mu / 方案 §5 矩阵 config）
 *
 * 按 src/config/log4j.ts 可独立测的导出契约（formatMessage 为模块私有，不可直接断言——
 * 可测性现状：日志格式化函数未导出，只记录上报）：
 * ① ILLEGAL_ROUTE_WHITELIST 正则命中样例（swagger/docs/favicon/health/根路径/静态资源）；
 * ② 业务 API 路径不命中（白名单只豁免静态/探活，不放行业务路由）；
 * ③ 全级别日志函数（trace/debug/info/warn/error/fatal/cron）调用不抛错
 *    （真实写 src/logs/*.log 为运行时副作用，与现有 metrics/rateLimit 测试同款接受）；
 * ④ detailOnlyLogger 具名导出契约（trace 级 logger 实例）。
 *
 * logIllegalRequest 需真实落库（IllegalRequest.create）→ 不在 unit 层测（记录为未覆盖项）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/config/log4j.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import log4js from 'log4js'
import {
  ILLEGAL_ROUTE_WHITELIST,
  trace,
  debug,
  info,
  warn,
  error,
  fatal,
  cron,
  detailOnlyLogger
} from '../../../../apps/crossPlatformBackend/src/config/log4j'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：日志写本地文件非网络，真实 fetch 若被误触立即炸出
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// 收尾关闭 log4js 文件流，避免测试进程挂起（cache/rateLimit 测试同款收尾）
after(async () => {
  try {
    await log4js.shutdown()
  } catch {
    // ignore
  }
})

/** 命中白名单任一正则 */
const isWhitelisted = (path: string) => ILLEGAL_ROUTE_WHITELIST.some((re) => re.test(path))

test('① ILLEGAL_ROUTE_WHITELIST 命中样例：swagger/docs/favicon/health/根/静态资源', () => {
  const hits = [
    '/swagger-html',
    '/swagger/index.html',
    '/docs',
    '/docs/getting-started',
    '/favicon.ico',
    '/api/health',
    '/',
    '/static/app.js',
    '/assets/logo.png',
    '/robots.txt'
  ]
  for (const path of hits) {
    assert.ok(isWhitelisted(path), `静态/探活路径 ${path} 应命中白名单`)
  }
})

test('② 业务 API 路径不命中（白名单不放行业务路由）', () => {
  const misses = ['/api/user/login', '/api/share/works', '/api/blog/list', '/api/user/registerX']
  for (const path of misses) {
    assert.equal(isWhitelisted(path), false, `业务路径 ${path} 不应命中白名单`)
  }
  // 边界：/api/healthX 不被 /api/health$ 误命中；/api/docs 不被 /docs 误命中
  assert.equal(isWhitelisted('/api/health-check'), false, 'health 正则锚定结尾')
  assert.equal(isWhitelisted('/api/docs'), false, 'docs 正则不锚定 /api 前缀业务路由')
})

test('③ 全级别日志函数调用不抛错（info 及以上批量入 dbLog 缓冲由 fail-silent 兜底）', () => {
  assert.doesNotThrow(() => trace('单元测试 trace', { ip: '127.0.0.1' }))
  assert.doesNotThrow(() => debug('单元测试 debug'))
  assert.doesNotThrow(() => info('单元测试 info', { ip: '127.0.0.1', path: '/api/test' }))
  assert.doesNotThrow(() => warn('单元测试 warn'))
  assert.doesNotThrow(() => error('单元测试 error'))
  assert.doesNotThrow(() => fatal('单元测试 fatal'))
  assert.doesNotThrow(() => cron('单元测试 cron 任务日志'))
})

test('④ detailOnlyLogger 具名导出契约：trace 级 logger 实例', () => {
  assert.ok(detailOnlyLogger, 'detailOnlyLogger 已导出')
  assert.equal(typeof detailOnlyLogger.trace, 'function')
  assert.doesNotThrow(() => detailOnlyLogger.trace('[log4j] detail-only 输出不抛错'))
})
