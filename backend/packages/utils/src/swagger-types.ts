/**
 * Swagger 响应类型定义
 * 用于 koa-swagger-decorator 的响应 Schema 定义
 */

import { z } from 'koa-swagger-decorator'

/**
 * 基础成功响应 Schema（用于 Swagger 文档的通用成功响应）
 * 注意：必须用 msg 字段，与 fileManagerServer 的 OkRes（用 message）不同
 */
export const OkRes = z.object({
  code: z.number(),
  success: z.boolean(),
  msg: z.string(),
  data: z.any().optional(),
})

/**
 * 构建通用响应 Schema
 * ⚠️ 实际源文件为 commonResponse，不是 buildResponseSchema
 *
 * @param extraData data 字段中额外需要的属性定义
 *
 * @example
 * ```typescript
 * // crossPlatformBackend 大量使用场景：
 * const UserListRes = commonResponse({
 *   data: z.object({
 *     countId: z.string(),
 *     current: z.number(),
 *     // ... 胖结构字段
 *   })
 * })
 * ```
 */
export function commonResponse(params?: object) {
  return z.object({
    code: z.number(),
    success: z.boolean(),
    msg: z.string(),
    ...{
      data: z.object({}),
      ...params,
    },
  })
}

/**
 * 基础分页响应 Schema（精简版，对齐 useSearchTable）
 */
export const PaginationDataRes = z.object({
  records: z.array(z.any()),
  total: z.number(),
  current: z.number(),
  size: z.number(),
  pages: z.number(),
})
