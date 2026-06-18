/**
 * 请求日志中间件工厂
 * 框架无关设计，调用方注入日志函数
 */

export interface RequestLogContext {
  ip?: string
  method?: string
  url?: string
  statusCode?: number
  userAgent?: string
  responseTime?: number
  [key: string]: unknown
}

export interface RequestLoggerOptions {
  /**
   * 从上下文提取 IP 的函数
   * @example ctx => ctx.request.ip || ctx.get('x-forwarded-for') || ctx.ip
   */
  getIp?: (ctx: unknown) => string
  /**
   * 日志函数
   * @param level 日志级别
   * @param message 日志消息
   * @param context 上下文信息
   *
   * @example
   * ```typescript
   * // 使用 log4j
   * log: (level, msg, ctx) => logger[level]?.(msg, ctx)
   *
   * // 使用 console
   * log: (level, msg, ctx) => console[level]?.(msg, ctx)
   * ```
   */
  log?: (level: 'trace' | 'info' | 'error', message: string, context?: RequestLogContext) => void
}

/**
 * 创建请求日志中间件
 *
 * 记录请求开始/结束时间、响应状态、耗时
 *
 * @param options 配置项
 *
 * @example
 * ```typescript
 * // Koa 使用
 * app.use(createRequestLogger({
 *   getIp: ctx => ctx.request.ip || ctx.get('x-forwarded-for') || ctx.ip,
 *   log: (level, msg, ctx) => logger[level]?.(msg, ctx)
 * }))
 * ```
 */
export function createRequestLogger(
  options: RequestLoggerOptions = {}
): (ctx: unknown, next: () => Promise<void>) => Promise<void> {
  const { getIp, log } = options

  return async (ctx: unknown, next: () => Promise<void>) => {
    const start = Date.now()

    // 提取 IP
    const ip = getIp ? getIp(ctx) : undefined

    // 记录请求开始
    if (log) {
      const method = (ctx as { method?: string }).method
      const url = (ctx as { url?: string }).url
      log('trace', `请求开始 - ${method} ${url}`, { ip })
    }

    try {
      await next()

      // 记录请求完成
      const ms = Date.now() - start
      const statusCode = (ctx as { status?: number }).status
      const method = (ctx as { method?: string }).method
      const url = (ctx as { url?: string }).url
      if (log) {
        log('info', `请求结束 - ${method} ${url} - 状态码:${statusCode} - 响应时间:${ms}ms`, {
          ip,
          statusCode,
          responseTime: ms,
        })
      }
    } catch (error) {
      // 记录错误
      const ms = Date.now() - start
      const method = (ctx as { method?: string }).method
      const url = (ctx as { url?: string }).url
      const err = error as Error
      if (log) {
        log(
          'error',
          `请求错误 - ${method} ${url} - 响应时间:${ms}ms - 错误信息:${err?.message ?? String(error)}`,
          { ip, responseTime: ms }
        )
      }
      throw error
    }
  }
}
