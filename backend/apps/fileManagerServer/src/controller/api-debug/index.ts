import { routeConfig, responses, body, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { OkRes } from '../common/responseType'
import { executeApiDebugRequest } from '../../services/apiDebugService'

const headerRecord = z.record(z.string()).optional()

/**
 * API 调试域控制器
 * 负责请求参数校验和调试请求响应包装，具体转发由 Service 处理。
 */
export class ApiDebugController {
  @routeConfig({
    method: 'post',
    path: '/api-debug/requests/execute',
    summary: '执行 API 调试请求',
    tags: ['api-debug']
  })
  @body(z.object({
    documentId: z.number().optional(),
    method: z.string(),
    url: z.string(),
    query: z.array(z.object({ key: z.string(), value: z.string(), enabled: z.boolean().optional() })).optional(),
    pathParams: z.record(z.string()).optional(),
    headers: headerRecord,
    cookies: headerRecord,
    body: z.any().optional(),
    timeoutMs: z.number().optional()
  }))
  @responses(OkRes)
  async execute(ctx: Context, args: any) {
    const result = await executeApiDebugRequest(args.body || {})
    ctx.body = { success: true, data: result }
  }
}
