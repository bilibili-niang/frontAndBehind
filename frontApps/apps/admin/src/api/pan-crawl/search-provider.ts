/**
 * Search Provider API 客户端
 *
 * 搜索接口配置管理接口
 */

import { reqResolve } from '@pkg/utils'
import request from '@/api/request'
import type { ResponseBody } from '@/api/request'

export type SearchProviderType = 'serpapi' | 'bocha' | 'duckduckgo' | 'bing' | 'uapi' | 'baiduAiSearch' | 'tgChannel'

export interface SearchProviderConfig {
  id: string
  name: string
  type: SearchProviderType
  isEnabled: boolean
  isDefault: boolean
  priority: number
  config: Record<string, any>
  /** 是否内置 provider（不可删除） */
  isBuiltIn?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface AddSearchProviderParams {
  name: string
  /** 内置 type 不可新增（前端会自动从 options 中过滤） */
  type: 'serpapi' | 'bocha' | 'duckduckgo'
  isEnabled?: boolean
  isDefault?: boolean
  priority?: number
  config: Record<string, any>
}

export interface UpdateSearchProviderParams {
  name?: string
  isEnabled?: boolean
  isDefault?: boolean
  priority?: number
  config?: Record<string, any>
}

/** 内置 provider 的 type 列表（前端不允许新增） */
export const BUILT_IN_PROVIDER_TYPES = ['duckduckgo', 'tgChannel'] as const

/** 非内置 type 列表（"新增 provider"下拉用） */
export const ADDABLE_PROVIDER_TYPES = ['serpapi', 'bocha'] as const

export const listSearchProviders = (): ResponseBody<SearchProviderConfig[]> =>
  reqResolve(request.get('/api/pan-crawl/search-providers')).reqToast({ showSuccess: false })

export const getSearchProvider = (id: string): ResponseBody<SearchProviderConfig> =>
  reqResolve(request.get(`/api/pan-crawl/search-providers/${id}`)).reqToast({ showSuccess: false })

export const addSearchProvider = (data: AddSearchProviderParams): ResponseBody<SearchProviderConfig> =>
  reqResolve(request.post('/api/pan-crawl/search-providers', data)).reqToast({ successMsg: '添加搜索提供者成功' })

export const updateSearchProvider = (id: string, data: UpdateSearchProviderParams): ResponseBody<SearchProviderConfig> =>
  reqResolve(request.put(`/api/pan-crawl/search-providers/${id}`, data)).reqToast({ successMsg: '更新搜索提供者成功' })

export const deleteSearchProvider = (id: string): ResponseBody<null> =>
  reqResolve(request.delete(`/api/pan-crawl/search-providers/${id}`)).reqToast({ successMsg: '删除搜索提供者成功' })

export const setDefaultSearchProvider = (id: string): ResponseBody<null> =>
  reqResolve(request.post(`/api/pan-crawl/search-providers/${id}/set-default`)).reqToast({ successMsg: '设置默认搜索提供者成功' })

export const toggleSearchProvider = (id: string, isEnabled: boolean): ResponseBody<SearchProviderConfig> =>
  reqResolve(request.post(`/api/pan-crawl/search-providers/${id}/toggle`, { isEnabled })).reqToast({ successMsg: `${isEnabled ? '启用' : '禁用'}成功` })

export const testSearchProvider = (id: string): ResponseBody<{ success: boolean; message: string }> =>
  reqResolve(request.post(`/api/pan-crawl/search-providers/${id}/test`))

export const getDefaultSearchProvider = (): ResponseBody<SearchProviderConfig | null> =>
  reqResolve(request.get('/api/pan-crawl/search-providers/default')).reqToast({ showSuccess: false })