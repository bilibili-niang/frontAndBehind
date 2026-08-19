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
// 全部统一返回 Promise<ApiResponse<T>>（request.get 在 AppRequest 类型下返回 ResponseData<T>，
// 两者结构兼容 — 都含 success/data/msg/code；调用方通常 await 后取 res.data）

export const listShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve<PaginationData<ShareItem>>(request.get('/share/list', { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareItem>>

export const getShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.get(`/share/detail/${id}` as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<ShareItem>

export const createShare = (data: Partial<ShareItem>): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.post('/share/create', data as any))
    .reqToast({ successMsg: '发布成功' }) as unknown as ResponseBody<ShareItem>

export const updateShare = (id: string, data: Partial<ShareItem>): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.put(`/share/update/${id}`, data as any))
    .reqToast({ successMsg: '更新成功' }) as unknown as ResponseBody<ShareItem>

export const removeShare = (id: string): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.delete(`/share/remove/${id}` as any))
    .reqToast({ successMsg: '已下架' }) as unknown as ResponseBody<ShareItem>

export const restoreShare = (id: string): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.post(`/share/restore/${id}` as any))
    .reqToast({ successMsg: '已重新上架' }) as unknown as ResponseBody<ShareItem>

export const myPublish = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve<PaginationData<ShareItem>>(request.get('/share/my-publish', { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareItem>>

export const myFavorite = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve<PaginationData<ShareItem>>(request.get('/share/my-favorite', { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareItem>>

// ============ 互动 API ============

export const toggleFavorite = (shareId: string): ResponseBody<{ favorited: boolean }> =>
  reqResolve<{ favorited: boolean }>(request.post(`/share/favorite/${shareId}` as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<{ favorited: boolean }>

export const toggleLike = (shareId: string): ResponseBody<{ liked: boolean }> =>
  reqResolve<{ liked: boolean }>(request.post(`/share/like/${shareId}` as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<{ liked: boolean }>

export const listComments = (shareId: string, params: ListParams): ResponseBody<PaginationData<ShareComment>> =>
  reqResolve<PaginationData<ShareComment>>(request.get(`/share/comment/${shareId}`, { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareComment>>

export const createComment = (shareId: string, content: string, parentId?: string): ResponseBody<ShareComment> =>
  reqResolve<ShareComment>(request.post(`/share/comment/${shareId}`, { content, parentId } as any))
    .reqToast({ successMsg: '评论成功' }) as unknown as ResponseBody<ShareComment>

export const deleteComment = (id: string): ResponseBody<ShareComment> =>
  reqResolve<ShareComment>(request.delete(`/share/comment/delete/${id}` as any))
    .reqToast({ successMsg: '已删除' }) as unknown as ResponseBody<ShareComment>

export const reportShare = (shareId: string, reason: number, description?: string): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.post(`/share/report/${shareId}`, { reason, description } as any))
    .reqToast({ successMsg: '举报成功' }) as unknown as ResponseBody<ShareItem>

// ============ TMDB 搜刮 ============

export const scrapeShare = (title: string, year?: number): ResponseBody<ScrapedData | null> =>
  reqResolve<ScrapedData | null>(request.post('/share/scrape', { title, year } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<ScrapedData | null>

// ============ 分类 / 标签 ============

export const listCategories = (): ResponseBody<ShareCategory[]> =>
  reqResolve<ShareCategory[]>(request.get('/share/category/list' as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<ShareCategory[]>

export const listTags = (): ResponseBody<ShareTag[]> =>
  reqResolve<ShareTag[]>(request.get('/share/tag/list' as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<ShareTag[]>

// ============ 后台管理 API ============

export const adminListShares = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve<PaginationData<ShareItem>>(request.get('/admin/share/list', { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareItem>>

export const adminRemoveShare = (id: string): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.delete(`/admin/share/remove/${id}` as any))
    .reqToast({ successMsg: '已强制删除' }) as unknown as ResponseBody<ShareItem>

export const adminRestoreShare = (id: string): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.post(`/admin/share/restore/${id}` as any))
    .reqToast({ successMsg: '已恢复' }) as unknown as ResponseBody<ShareItem>

export const adminCreateCategory = (data: Partial<ShareCategory>): ResponseBody<ShareCategory> =>
  reqResolve<ShareCategory>(request.post('/admin/share/category/create', data as any))
    .reqToast({ successMsg: '创建成功' }) as unknown as ResponseBody<ShareCategory>

export const adminUpdateCategory = (id: string, data: Partial<ShareCategory>): ResponseBody<ShareCategory> =>
  reqResolve<ShareCategory>(request.put(`/share/category/update/${id}`, data as any))
    .reqToast({ successMsg: '更新成功' }) as unknown as ResponseBody<ShareCategory>

export const adminDeleteCategory = (id: string): ResponseBody<ShareCategory> =>
  reqResolve<ShareCategory>(request.delete(`/share/category/delete/${id}` as any))
    .reqToast({ successMsg: '已删除' }) as unknown as ResponseBody<ShareCategory>

export const adminCreateTag = (data: Partial<ShareTag>): ResponseBody<ShareTag> =>
  reqResolve<ShareTag>(request.post('/admin/share/tag/create', data as any))
    .reqToast({ successMsg: '创建成功' }) as unknown as ResponseBody<ShareTag>

export const adminUpdateTag = (id: string, data: Partial<ShareTag>): ResponseBody<ShareTag> =>
  reqResolve<ShareTag>(request.put(`/share/tag/update/${id}`, data as any))
    .reqToast({ successMsg: '更新成功' }) as unknown as ResponseBody<ShareTag>

export const adminDeleteTag = (id: string): ResponseBody<ShareTag> =>
  reqResolve<ShareTag>(request.delete(`/share/tag/delete/${id}` as any))
    .reqToast({ successMsg: '已删除' }) as unknown as ResponseBody<ShareTag>

export const adminPendingReports = (params: ListParams): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve<PaginationData<ShareItem>>(request.get('/admin/share/report/pending', { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareItem>>

export const adminHandleReport = (id: string, action: 'handled' | 'ignored'): ResponseBody<ShareItem> =>
  reqResolve<ShareItem>(request.post(`/admin/share/report/handle/${id}`, { action } as any))
    .reqToast({ successMsg: '处理成功' }) as unknown as ResponseBody<ShareItem>

export const adminRecentComments = (params: ListParams): ResponseBody<PaginationData<ShareComment>> =>
  reqResolve<PaginationData<ShareComment>>(request.get('/admin/share/comment/recent', { params } as any))
    .reqToast({ showSuccess: false }) as unknown as ResponseBody<PaginationData<ShareComment>>