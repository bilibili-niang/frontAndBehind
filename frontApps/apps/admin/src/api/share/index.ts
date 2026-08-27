/**
 * Share API 客户端
 *
 * Story: 2.1-2.5 + 3.1-3.4 + 4.1 + 5.x
 *
 * 首次在 share 模块落地 reqResolve + reqToast（CLAUDE.md §8.3 缺口）
 */

import { reqResolve } from '@pkg/utils'
import request from '@/api/request'
import type { RequestPagination, ResponseBody, PaginationData } from '@/api/request'

// ============ 类型定义 ============

export interface ShareItem {
  id: string
  userId: string
  title: string
  url: string
  platform: string
  categoryId: string
  extractCode: string | null
  status: number
  viewCount: number
  createdAt: string
  updatedAt: string
}

export interface ShareCategory {
  id: string
  name: string
  slug: string
  icon: string
  order: number
  description: string | null
}

export interface ListParams extends Partial<RequestPagination> {
  keyword?: string
  categoryId?: string
  platform?: string
  status?: number
}

// ============ C 端公开 API ============

export const listShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/api/share/list', { params })).reqToast({ showSuccess: false })

export const getShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve(request.get(`/api/share/detail/${id}`)).reqToast({ showSuccess: false })

// ============ 分类 ============

export const listCategories = (): ResponseBody<ShareCategory[]> =>
  reqResolve(request.get('/api/share/category/list')).reqToast({ showSuccess: false })

// ============ 后台管理 API ============

export const adminListShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/api/admin/share/list', { params })).reqToast({ showSuccess: false })

export const adminRemoveShare = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/api/admin/share/remove/${id}`)).reqToast({ successMsg: '已强制删除' })

export const adminRestoreShare = (id: string): ResponseBody<any> =>
  reqResolve(request.post(`/api/admin/share/restore/${id}`)).reqToast({ successMsg: '已恢复' })

export const adminCreateCategory = (data: Partial<ShareCategory>): ResponseBody<ShareCategory> =>
  reqResolve(request.post('/api/admin/share/category/create', data)).reqToast({ successMsg: '创建成功' })

export const adminUpdateCategory = (id: string, data: Partial<ShareCategory>): ResponseBody<any> =>
  reqResolve(request.put(`/api/admin/share/category/update/${id}`, data)).reqToast({ successMsg: '更新成功' })

export const adminDeleteCategory = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/api/admin/share/category/delete/${id}`)).reqToast({ successMsg: '已删除' })
