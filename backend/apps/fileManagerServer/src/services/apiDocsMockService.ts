import { apiDocSequelizeRepo, mockRouteSequelizeRepo } from '../repository/sequelize'
import type { PageRequest, PageResult } from '../types/pagination'

/**
 * api-docs-mock 域 Service
 * 负责 API 文档管理和 Mock 路由相关业务逻辑
 * 替代 DatabaseService 中的 api-docs-mock 相关方法
 */
export interface ApiDocItem {
  id: number;
  name: string;
  source_file: string;
  openapi_data: string | null;
  created_at: string;
  updated_at: string;
}

export interface MockRouteItem {
  id: number;
  method: string;
  path: string;
  response: any;
  created_at: string;
  updated_at: string;
}

export class ApiDocsMockService {
  // ==================== API 文档管理 ====================

  async getApiDocs(req?: PageRequest): Promise<PageResult<ApiDocItem>> {
    const result = await apiDocSequelizeRepo.findPage(req || {})
    return {
      ...result,
      records: result.records.map((r: any) => ({
        id: Number(r.id),
        name: String(r.name || ''),
        source_file: String(r.source_file || ''),
        openapi_data: r.openapi_data ?? null,
        created_at: String(r.createdAt || ''),
        updated_at: String(r.updatedAt || ''),
      }))
    }
  }

  async getApiDocById(id: number): Promise<ApiDocItem | null> {
    const row = await apiDocSequelizeRepo.findById(BigInt(id))
    if (!row) return null
    return {
      id: Number(row.id),
      name: String(row.name || ''),
      source_file: String(row.source_file || ''),
      openapi_data: row.openapi_data ?? null,
      created_at: String(row.createdAt || ''),
      updated_at: String(row.updatedAt || ''),
    }
  }

  async addApiDoc(doc: { name: string; source_file?: string; openapi_data: string }): Promise<number> {
    const created = await apiDocSequelizeRepo.createRecord(doc)
    return Number(created.id)
  }

  async updateApiDoc(id: number, doc: { name?: string; source_file?: string; openapi_data?: string }): Promise<number> {
    await apiDocSequelizeRepo.updateById(BigInt(id), doc)
    return 1
  }

  async deleteApiDoc(id: number): Promise<number> {
    const deleted = await apiDocSequelizeRepo.deleteById(BigInt(id))
    return deleted
  }

  // ==================== Mock 路由管理 ====================

  async getMockRoutes(req?: PageRequest): Promise<PageResult<MockRouteItem>> {
    const result = await mockRouteSequelizeRepo.findPage(req || {})
    return {
      ...result,
      records: result.records.map((r: any) => ({
        id: Number(r.id),
        method: String(r.method || ''),
        path: String(r.path || ''),
        response: r.response ? JSON.parse(String(r.response)) : null,
        created_at: String(r.createdAt || ''),
        updated_at: String(r.updatedAt || ''),
      }))
    }
  }

  async addOrUpdateMockRoute(method: string, pathStr: string, response: any): Promise<void> {
    await mockRouteSequelizeRepo.upsertRecord(method, pathStr, JSON.stringify(response))
  }

  async updateMockRoute(oldMethod: string, oldPath: string, method: string, pathStr: string, response: any): Promise<void> {
    // 先删除旧的，再创建新的（因为 method+path 是复合键）
    await mockRouteSequelizeRepo.deleteByMethodAndPath(oldMethod, oldPath)
    await mockRouteSequelizeRepo.upsertRecord(method, pathStr, JSON.stringify(response))
  }

  async deleteMockRoute(method: string, pathStr: string): Promise<void> {
    await mockRouteSequelizeRepo.deleteByMethodAndPath(method, pathStr)
  }
}

export const apiDocsMockService = new ApiDocsMockService()
