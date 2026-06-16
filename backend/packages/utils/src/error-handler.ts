/**
 * 统一错误处理中间件工厂（框架无关版）
 * 接收外部注入的 logger 函数和响应构建函数
 */

import { formatError } from './error'
import { BusinessError } from './error'
import type { ErrorInput, FormattedError } from './error'

export interface FrameworkAdapter {
  getIp?: (ctx: unknown) => string
  getMethod?: (ctx: unknown) => string
  getPath?: (ctx: unknown) => string
  getStatus?: (ctx: unknown) => number
  getBody?: (ctx: unknown) => unknown
  getQuery?: (ctx: unknown) => unknown
  getHeaders?: (ctx: unknown) => Record<string, unknown>
  getUserAgent?: (ctx: unknown) => string
  setBody?: (ctx: unknown, body: unknown) => void
  setStatus?: (ctx: unknown, status: number) => void
}

/**
 * 创建错误处理中间件
 *
 * @param logger 日志函数，签名为 (level: string, message: string, context?: object) => void
 * @param adapter 框架适配选项
 * @returns 中间件函数
 *
 * @example
 * ```typescript
 * // Koa 使用
 * app.use(createErrorHandler(
 *   (level, msg, ctx) => logger[level]?.(msg, ctx),
 *   {
 *     getIp: ctx => ctx.ip,
 *     getMethod: ctx => ctx.method,
 *     getPath: ctx => ctx.path,
 *     getStatus: ctx => ctx.status,
 *     getBody: ctx => ctx.request.body,
 *     getQuery: ctx => ctx.query,
 *     getHeaders: ctx => ctx.headers,
 *     getUserAgent: ctx => ctx.headers['user-agent'],
 *     setBody: (ctx, body) => { ctx.body = body },
 *     setStatus: (ctx, status) => { ctx.status = status }
 *   }
 * ))
 * ```
 */
export function createErrorHandler(
  logger?: (level: string, message: string, context?: object) => void,
  adapter: FrameworkAdapter = {}
): (ctx: unknown, next: () => Promise<void>) => Promise<void> {
  return async (ctx: unknown, next: () => Promise<void>) => {
    try {
      await next()
    } catch (err: unknown) {
      const errorObj = err as Error & { status?: number; code?: number; data?: unknown }

      // 判断是否为业务错误
      if (err instanceof BusinessError) {
        if (adapter.setStatus) adapter.setStatus(ctx, err.code)
        if (adapter.setBody) {
          adapter.setBody(ctx, {
            code: err.code,
            success: false,
            msg: err.message,
            data: err.data,
          })
        }
        return
      }

      // 系统错误处理
      const status = errorObj.status || errorObj.code || 500
      if (adapter.setStatus) adapter.setStatus(ctx, status)

      // 记录错误日志
      if (logger) {
        logger(
          'error',
          JSON.stringify({
            message: errorObj.message,
            stack: errorObj.stack,
            name: errorObj.name,
          }),
          {
            ip: adapter.getIp?.(ctx),
            method: adapter.getMethod?.(ctx),
            path: adapter.getPath?.(ctx),
            statusCode: status,
            headers: adapter.getHeaders?.(ctx),
            payload: adapter.getBody?.(ctx) ?? adapter.getQuery?.(ctx),
            userAgent: adapter.getUserAgent?.(ctx),
          }
        )
      }

      // 格式化错误响应
      const formatted = formatError(err)
      if (adapter.setBody) {
        adapter.setBody(ctx, {
          code: status,
          success: false,
          msg: formatted.message,
          data: process.env.NODE_ENV === 'development'
            ? { issues: formatted.issues, detail: formatted.detail, stack: errorObj.stack }
            : { issues: formatted.issues },
        })
      }
    }
  }
}
