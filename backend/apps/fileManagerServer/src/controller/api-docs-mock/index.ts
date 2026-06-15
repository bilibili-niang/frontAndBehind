import { routeConfig, responses, body, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import { OkRes } from '../common/responseType'
import { apiDocsMockService } from '../../services/apiDocsMockService'
import type { PageRequest } from '../../types/pagination'

function parsePageRequest(query: any): PageRequest {
  return {
    current: query.current ? parseInt(String(query.current), 10) : undefined,
    size: query.size ? parseInt(String(query.size), 10) : undefined,
    descs: query.descs ? String(query.descs) : undefined,
    ascs: query.ascs ? String(query.ascs) : undefined,
    keyword: query.keyword ? String(query.keyword) : undefined,
  }
}

/**
 * API 文档与 Mock 域控制器
 * 涵盖：API 文档 CRUD、Mock 路由 CRUD
 * 严格遵循 Router → Controller → Service → Repository 分层
 */
class ApiDocsMockController {
  /** ========== API Docs API 文档 ========== */

  /** 获取 API 文档列表（分页查询） */
  @routeConfig({
    method: 'get',
    path: '/config/api-docs',
    summary: '获取API文档列表（分页查询）',
    tags: ['api-docs-mock']
  })
  @responses(OkRes)
  async getApiDocs(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const data = await apiDocsMockService.getApiDocs(req)
    ctx.body = { success: true, data }
  }

  /** 新增 API 文档 */
  @routeConfig({ method: 'post', path: '/config/api-docs', summary: '新增API文档', tags: ['api-docs-mock'] })
  @body(z.object({ name: z.string(), source_file: z.string().optional(), openapi_data: z.string() }))
  @responses(OkRes)
  async addApiDoc(ctx: Context, args: any) {
    const { name, source_file, openapi_data } = args.body || {}
    try {
      JSON.parse(openapi_data)
    } catch {
      ctx.status = 400
      ctx.body = { success: false, error: 'Invalid JSON format' }
      return
    }
    const id = await apiDocsMockService.addApiDoc({ name, source_file, openapi_data })
    ctx.body = { success: true, data: { id }, message: 'Api doc added' }
  }

  /** 获取单个 API 文档 */
  @routeConfig({ method: 'get', path: '/config/api-docs/{id}', summary: '获取单个API文档', tags: ['api-docs-mock'] })
  @responses(OkRes)
  async getApiDocById(ctx: Context) {
    const id = Number((ctx.params as any)?.id)
    const doc = await apiDocsMockService.getApiDocById(id)
    if (!doc) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Api doc not found' }
      return
    }
    ctx.body = { success: true, data: doc }
  }

  /** 更新 API 文档 */
  @routeConfig({ method: 'put', path: '/config/api-docs/{id}', summary: '更新API文档', tags: ['api-docs-mock'] })
  @body(z.object({
    name: z.string().optional(),
    source_file: z.string().optional(),
    openapi_data: z.string().optional()
  }))
  @responses(OkRes)
  async updateApiDoc(ctx: Context, args: any) {
    const id = Number((ctx.params as any)?.id)
    const updates = args.body || {}
    if (updates.openapi_data) {
      try {
        JSON.parse(updates.openapi_data)
      } catch {
        ctx.status = 400
        ctx.body = { success: false, error: 'Invalid JSON format' }
        return
      }
    }
    await apiDocsMockService.updateApiDoc(id, updates)
    ctx.body = { success: true, message: 'Api doc updated' }
  }

  /** 删除 API 文档 */
  @routeConfig({ method: 'delete', path: '/config/api-docs/{id}', summary: '删除API文档', tags: ['api-docs-mock'] })
  @responses(OkRes)
  async deleteApiDoc(ctx: Context) {
    const id = Number((ctx.params as any)?.id)
    await apiDocsMockService.deleteApiDoc(id)
    ctx.body = { success: true, message: 'Api doc deleted' }
  }

  /** ========== Mock Routes Mock 路由 ========== */

  /** 获取 Mock 路由列表（分页查询） */
  @routeConfig({ method: 'get', path: '/mock/routes', summary: '获取Mock路由列表（分页查询）', tags: ['api-docs-mock'] })
  @responses(OkRes)
  async getMockRoutes(ctx: Context) {
    const req = parsePageRequest(ctx.query as any)
    const data = await apiDocsMockService.getMockRoutes(req)
    ctx.body = { success: true, data }
  }

  /** 新增或更新 Mock 路由（按 method+path UPSERT） */
  @routeConfig({ method: 'post', path: '/mock/routes', summary: '新增或更新Mock路由', tags: ['api-docs-mock'] })
  @body(z.object({ method: z.string(), path: z.string(), response: z.any().optional() }))
  @responses(OkRes)
  async upsertMockRoute(ctx: Context, args: any) {
    const { method, path, response } = args.body || {}
    await apiDocsMockService.addOrUpdateMockRoute(method, path, response)
    ctx.body = { success: true, message: 'Route saved' }
  }

  /** 更新 Mock 路由（先删旧再写新，因为 method+path 是复合键） */
  @routeConfig({ method: 'put', path: '/mock/routes/{id}', summary: '更新Mock路由', tags: ['api-docs-mock'] })
  @body(z.object({ method: z.string(), path: z.string(), response: z.any().optional() }))
  @responses(OkRes)
  async updateMockRoute(ctx: Context, args: any) {
    const id = Number((ctx.params as any)?.id)
    const { method, path, response } = args.body || {}
    const routes = await apiDocsMockService.getMockRoutes()
    const target = routes.records.find((r: any) => r.id === id)
    if (!target) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Mock route not found' }
      return
    }
    await apiDocsMockService.updateMockRoute(target.method, target.path, method, path, response)
    ctx.body = { success: true, message: 'Route updated' }
  }

  /** 删除 Mock 路由（按 method+path） */
  @routeConfig({ method: 'delete', path: '/mock/routes/{id}', summary: '删除Mock路由', tags: ['api-docs-mock'] })
  @responses(OkRes)
  async deleteMockRoute(ctx: Context) {
    const id = Number((ctx.params as any)?.id)
    const routes = await apiDocsMockService.getMockRoutes()
    const target = routes.records.find((r: any) => r.id === id)
    if (!target) {
      ctx.status = 404
      ctx.body = { success: false, error: 'Mock route not found' }
      return
    }
    await apiDocsMockService.deleteMockRoute(target.method, target.path)
    ctx.body = { success: true, message: 'Route deleted' }
  }
}

export { ApiDocsMockController }
