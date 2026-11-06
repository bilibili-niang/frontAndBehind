/**
 * Koa Context mock 工厂（方案 §3 helpers/ctx.ts）
 *
 * 零依赖手写（不用 jest/sinon，node:test 原生风格）：简单对象模拟 Koa Context 形状，
 * 只覆盖中间件/纯逻辑单测常用字段：status/body/set/ip/method/path/header/request/throw。
 * 需要更多字段时用 overrides 展开覆盖，或在使用侧按需补齐——保持「最小可用 + 可覆盖」契约。
 */
import type { Context } from 'koa'

export interface MockCtxOptions {
  /** 响应头记录器（ctx.set 的写入目标），默认内部自动创建；传入可在外部断言 */
  headers?: Record<string, string>
  /** 请求头（ctx.headers / ctx.get 的读取来源），默认 {} */
  requestHeaders?: Record<string, string>
  /** 请求体（ctx.request.body 读取来源），默认 undefined */
  requestBody?: unknown
  /** ctx.query（已解析的查询串对象），默认 {} */
  query?: Record<string, string>
}

/**
 * 创建一个最小可用的 Koa Context 形状对象。
 * 返回值强转 Context 仅为满足被测函数签名；字段为纯内存实现，不经过真实 Koa 管线。
 */
export function createMockCtx(overrides: Record<string, unknown> = {}, options: MockCtxOptions = {}): Context {
  const headers = options.headers ?? {}
  const requestHeaders = options.requestHeaders ?? {}

  const base = {
    // 响应侧
    status: 200,
    body: undefined as unknown,
    set: (key: string, value: string | string[]) => {
      headers[key] = Array.isArray(value) ? value.join(', ') : value
    },
    remove: (key: string) => {
      delete headers[key]
    },
    // 请求侧
    ip: '127.0.0.1',
    method: 'GET',
    path: '/',
    url: '/',
    header: requestHeaders,
    headers: requestHeaders,
    get: (key: string) => requestHeaders[key.toLowerCase()],
    query: options.query ?? {},
    request: {
      ip: '127.0.0.1',
      body: options.requestBody,
      headers: requestHeaders,
      get: (key: string) => requestHeaders[key.toLowerCase()]
    },
    response: {},
    state: {},
    app: {},
    // 部分中间件会调用 ctx.throw（如 jwtMust 401 分支）
    throw: (status: number, message?: string) => {
      const err = new Error(message || `HTTP ${status}`) as Error & { status: number }
      err.status = status
      throw err
    }
  }

  return { ...base, ...overrides } as unknown as Context
}
