/**
 * 统一错误处理工具
 * 提供框架无关的错误格式化和业务错误类
 */

/**
 * Zod Issue 结构
 */
export interface ZodIssue {
  message: string
  path: (string | number)[]
  code?: string
}

/**
 * 格式化后的错误结构
 */
export interface FormattedError {
  message: string
  issues: ZodIssue[]
  detail: Record<string, unknown>
}

/**
 * 错误对象类型
 */
export type ErrorInput = Error | Record<string, unknown> | unknown

/**
 * 统一错误格式化
 * 兼容 Zod/koa-swagger-decorator 的错误结构（issues 或 errors）
 * 纯函数，无外部依赖，直接复用
 */
export const formatError = (err: ErrorInput): FormattedError => {
  try {
    const errorObj = err as Record<string, unknown>
    const issues: ZodIssue[] = Array.isArray(errorObj?.issues)
      ? (errorObj.issues as ZodIssue[])
      : Array.isArray(errorObj?.errors)
        ? (errorObj.errors as ZodIssue[])
        : []

    if (issues.length > 0) {
      const first = issues[0] || ({} as ZodIssue)
      const message = first?.message || '参数校验失败'
      const path = first?.path || []
      const code = first?.code
      return {
        message,
        issues,
        detail: { path, code },
      }
    }

    // 非校验错误，尽量保留原始信息
    const message = (errorObj?.message as string) || '服务器内部错误'
    return { message, issues: [], detail: { name: errorObj?.name } }
  } catch (_) {
    return { message: '服务器内部错误', issues: [], detail: {} }
  }
}

/**
 * 错误码枚举
 * 建议保留在 @behind/utils 中，因为 HTTP 状态码是通用的
 */
export enum ErrorCode {
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  INTERNAL_ERROR = 500,
}

/**
 * 业务错误类
 * 纯类，不依赖任何框架
 */
export class BusinessError extends Error {
  public code: number
  public data?: unknown

  constructor(message: string, code: number = ErrorCode.BAD_REQUEST, data?: unknown) {
    super(message)
    this.name = 'BusinessError'
    this.code = code
    this.data = data
  }
}
