import { Context, Next } from 'koa'
import { error } from '@/config/log4j'
import { ctxBody, formatError, BusinessError, ResponseCode } from '@/utils'

/**
 * HTTP 错误类型
 */
interface HttpError extends Error {
  status?: number
}

/**
 * 统一错误处理中间件
 * 捕获所有未处理的错误，统一格式化并返回
 *
 * 处理逻辑：
 * 1. 业务错误（BusinessError）：返回指定的状态码和错误信息
 * 2. 系统错误：返回 500 状态码，记录详细日志
 */
export const errorHandler = async (ctx: Context, next: Next) => {
  try {
    await next()
  } catch (err: unknown) {
    const errorObj = err as HttpError

    // 判断是否为业务错误
    if (err instanceof BusinessError) {
      ctx.status = err.code
      ctx.body = ctxBody({
        code: err.code,
        success: false,
        msg: err.message,
        data: err.data
      })
      return
    }

    // 参数校验错误统一按客户端错误返回
    const validationError = Array.isArray((err as any)?.issues) || Array.isArray((err as any)?.errors)
    ctx.status = validationError ? ResponseCode.BAD_REQUEST : (errorObj.status || ResponseCode.INTERNAL_ERROR)

    // 记录错误日志
    error(JSON.stringify({
      message: errorObj.message,
      stack: errorObj.stack,
      name: errorObj.name
    }), {
      ip: ctx.ip,
      method: ctx.method,
      path: ctx.path,
      statusCode: ctx.status,
      headers: ctx.headers as Record<string, unknown>,
      payload: ctx.request.body ?? ctx.query,
      userAgent: ctx.headers['user-agent'] as string
    })

    // 格式化错误响应
    const formatted = formatError(err)
    ctx.body = ctxBody({
      code: ctx.status,
      success: false,
      msg: formatted.message,
      data: process.env.NODE_ENV === 'development'
        ? { issues: formatted.issues, detail: formatted.detail, stack: errorObj.stack }
        : { issues: formatted.issues }
    })
  }
}
