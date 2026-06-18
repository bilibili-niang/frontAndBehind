export * from './process-port'
export * from './error-logger'
export * from './response'
export * from './error'
export * from './error-handler'
export * from './swagger-types'
export * from './jwt'
export * from './logger'
export * from './zod-schemas'

// 兼容旧的 ctxBody 用法
import { successResponse, errorResponse } from './response'
export const ctxBody = (body: { success?: boolean; code?: number; msg?: string; data?: unknown }) => {
  if (body.success === false) {
    return errorResponse(body.msg || '操作失败', body.code ?? 500, body.data ?? null)
  }
  return successResponse(body.data ?? null, body.msg, body.code)
}

// 兼容旧的 jwtDecryption 名字（实际是 jwtDecrypt）
export { jwtDecrypt as jwtDecryption } from './jwt'
