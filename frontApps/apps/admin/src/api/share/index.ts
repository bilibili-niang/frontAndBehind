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
  description: string | null
  coverImage: string | null
  extractCode: string | null
  scrapedData: ScrapedData | null
  status: number
  viewCount: number
  createdAt: string
  updatedAt: string
}

export interface ScrapedData {
  tmdbId?: number
  mediaType?: 'movie' | 'tv'
  title?: string
  originalTitle?: string
  poster?: string
  backdrop?: string
  score?: number
  year?: number
  runtime?: number
  cast?: string[]
  director?: string
  overview?: string
  genres?: string[]
  releaseDate?: string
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
  sourceType?: 'manual' | 'crawl' | 'all'
}

// ============ C 端公开 API ============

export const listShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/api/share/list', { params })).reqToast({ showSuccess: false })

export const getShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve(request.get(`/api/share/detail/${id}`)).reqToast({ showSuccess: false })

export const createShare = (data: Partial<ShareItem>): ResponseBody<ShareItem> =>
  reqResolve(request.post('/api/share/create', data)).reqToast({ successMsg: '发布成功' })

export const updateShare = (id: string, data: Partial<ShareItem>): ResponseBody<any> =>
  reqResolve(request.put(`/api/share/update/${id}`, data)).reqToast({ successMsg: '更新成功' })

export const removeShare = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/api/share/remove/${id}`)).reqToast({ successMsg: '已下架' })

export const restoreShare = (id: string): ResponseBody<any> =>
  reqResolve(request.post(`/api/share/restore/${id}`)).reqToast({ successMsg: '已重新上架' })

export const myPublish = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/api/share/my-publish', { params })).reqToast({ showSuccess: false })

// ============ TMDB 搜刮 ============

export const scrapeShare = (title: string, year?: number): ResponseBody<ScrapedData | null> =>
  reqResolve(request.post('/api/share/scrape', { title, year })).reqToast({ showSuccess: false })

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
