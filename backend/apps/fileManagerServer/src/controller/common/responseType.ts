import { z } from 'koa-swagger-decorator'

/**
 * 公共响应类型
 * 所有域的 Controller 统一引用此文件，避免重复定义
 */
export const OkRes = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  message: z.string().optional()
})
