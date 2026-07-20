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
  likeCount: number
  favoriteCount: number
  commentCount: number
  viewCount: number
  reportCount: number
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

export interface ShareTag {
  id: string
  name: string
  slug: string
  useCount: number
}

export interface ShareComment {
  id: string
  shareId: string
  userId: string
  content: string
  parentId: string | null
  status: number
  createdAt: string
}

export interface ListParams extends Partial<RequestPagination> {
  keyword?: string
  categoryId?: string
  platform?: string
  status?: number
}

// ============ C 端公开 API ============

export const listShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/share/list', { params })).reqToast({ showSuccess: false })

export const getShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve(request.get(`/share/detail/${id}`)).reqToast({ showSuccess: false })

export const createShare = (data: Partial<ShareItem>): ResponseBody<ShareItem> =>
  reqResolve(request.post('/share/create', data)).reqToast({ successMsg: '发布成功' })

export const updateShare = (id: string, data: Partial<ShareItem>): ResponseBody<any> =>
  reqResolve(request.put(`/share/update/${id}`, data)).reqToast({ successMsg: '更新成功' })

export const removeShare = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/share/remove/${id}`)).reqToast({ successMsg: '已下架' })

export const restoreShare = (id: string): ResponseBody<any> =>
  reqResolve(request.post(`/share/restore/${id}`)).reqToast({ successMsg: '已重新上架' })

export const myPublish = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/share/my-publish', { params })).reqToast({ showSuccess: false })

export const myFavorite = (params: ListParams): ResponseBody<PaginationData<any>> =>
  reqResolve(request.get('/share/my-favorite', { params })).reqToast({ showSuccess: false })

// ============ 互动 API ============

export const toggleFavorite = (shareId: string): ResponseBody<{ favorited: boolean }> =>
  reqResolve(request.post(`/share/favorite/${shareId}`)).reqToast({ showSuccess: false })

export const toggleLike = (shareId: string): ResponseBody<{ liked: boolean }> =>
  reqResolve(request.post(`/share/like/${shareId}`)).reqToast({ showSuccess: false })

export const listComments = (shareId: string, params: ListParams): ResponseBody<PaginationData<ShareComment>> =>
  reqResolve(request.get(`/share/comment/${shareId}`, { params })).reqToast({ showSuccess: false })

export const createComment = (shareId: string, content: string, parentId?: string): ResponseBody<ShareComment> =>
  reqResolve(request.post(`/share/comment/${shareId}`, { content, parentId })).reqToast({ successMsg: '评论成功' })

export const deleteComment = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/share/comment/delete/${id}`)).reqToast({ successMsg: '已删除' })

export const reportShare = (shareId: string, reason: number, description?: string): ResponseBody<any> =>
  reqResolve(request.post(`/share/report/${shareId}`, { reason, description })).reqToast({ successMsg: '举报成功' })

// ============ TMDB 搜刮 ============

export const scrapeShare = (title: string, year?: number): ResponseBody<ScrapedData | null> =>
  reqResolve(request.post('/share/scrape', { title, year })).reqToast({ showSuccess: false })

// ============ 分类 / 标签 ============

export const listCategories = (): ResponseBody<ShareCategory[]> =>
  reqResolve(request.get('/share/category/list')).reqToast({ showSuccess: false })

export const listTags = (): ResponseBody<ShareTag[]> =>
  reqResolve(request.get('/share/tag/list')).reqToast({ showSuccess: false })

// ============ 后台管理 API ============

export const adminListShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get('/admin/share/list', { params })).reqToast({ showSuccess: false })

export const adminRemoveShare = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/admin/share/remove/${id}`)).reqToast({ successMsg: '已强制删除' })

export const adminRestoreShare = (id: string): ResponseBody<any> =>
  reqResolve(request.post(`/admin/share/restore/${id}`)).reqToast({ successMsg: '已恢复' })

export const adminCreateCategory = (data: Partial<ShareCategory>): ResponseBody<ShareCategory> =>
  reqResolve(request.post('/admin/share/category/create', data)).reqToast({ successMsg: '创建成功' })

export const adminUpdateCategory = (id: string, data: Partial<ShareCategory>): ResponseBody<any> =>
  reqResolve(request.put(`/share/category/update/${id}`, data)).reqToast({ successMsg: '更新成功' })

export const adminDeleteCategory = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/share/category/delete/${id}`)).reqToast({ successMsg: '已删除' })

export const adminCreateTag = (data: Partial<ShareTag>): ResponseBody<ShareTag> =>
  reqResolve(request.post('/admin/share/tag/create', data)).reqToast({ successMsg: '创建成功' })

export const adminUpdateTag = (id: string, data: Partial<ShareTag>): ResponseBody<any> =>
  reqResolve(request.put(`/share/tag/update/${id}`, data)).reqToast({ successMsg: '更新成功' })

export const adminDeleteTag = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/share/tag/delete/${id}`)).reqToast({ successMsg: '已删除' })

export const adminPendingReports = (params: ListParams): ResponseBody<PaginationData<any>> =>
  reqResolve(request.get('/admin/share/report/pending', { params })).reqToast({ showSuccess: false })

export const adminHandleReport = (id: string, action: 'handled' | 'ignored'): ResponseBody<any> =>
  reqResolve(request.post(`/admin/share/report/handle/${id}`, { action })).reqToast({ successMsg: '处理成功' })

export const adminRecentComments = (params: ListParams): ResponseBody<PaginationData<any>> =>
  reqResolve(request.get('/admin/share/comment/recent', { params })).reqToast({ showSuccess: false })