/**
 * Pan Crawl API 客户端
 *
 * 网盘资源爬取管理接口
 */

import { reqResolve } from '@pkg/utils'
import request from '@/api/request'
import type { RequestPagination, ResponseBody, PaginationData } from '@/api/request'

export interface PanCrawlTaskItem {
  id: string
  mode: string
  status: string
  keywordLimit: number | null
  pageLimit: number | null
  searchSuffix: string | null
  totalKeywords: number
  processedKeywords: number
  successCount: number
  failCount: number
  panLinkCount: number
  remark: string | null
  errorMessage: string | null
  keywords?: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
  finishedAt: string | null
}

export interface PanCrawlTaskProgress {
  taskId: string
  status: string
  totalKeywords: number
  processedKeywords: number
  successCount: number
  failCount: number
  panLinkCount: number
  updatedAt: string
}

export interface PanCrawlResourceItem {
  id: string
  taskId: string
  movieName: string
  source: string | null
  searchQuery: string | null
  movieInfo: string | null
  panUrl: string
  platform: string
  urlHash: string
  createdAt: string
  updatedAt: string
}

export interface CreatePanCrawlTaskParams {
  mode: 'auto' | 'manual'
  keywords?: string[]
  keywordLimit?: number
  pageLimit?: number
  enableAutoKeyword?: boolean
  searchSuffix?: string
  remark?: string
  providerId?: string  // 可选，指定使用哪个搜索提供者
}

export interface TaskListParams extends Partial<RequestPagination> {
  keyword?: string
  status?: string
  mode?: string
}

export interface ResourceListParams extends Partial<RequestPagination> {
  keyword?: string
  platform?: string
  source?: string
  taskId?: string
}

export const listPanCrawlTasks = (params: TaskListParams = {}): ResponseBody<PaginationData<PanCrawlTaskItem>> =>
  reqResolve(request.get('/api/pan-crawl/task', { params })).reqToast({ showSuccess: false })

export const createPanCrawlTask = (data: CreatePanCrawlTaskParams): ResponseBody<PanCrawlTaskItem> =>
  reqResolve(request.post('/api/pan-crawl/task', data)).reqToast({ successMsg: '爬取任务已创建' })

export const getPanCrawlTask = (taskId: string): ResponseBody<PanCrawlTaskItem> =>
  reqResolve(request.get(`/api/pan-crawl/task/${taskId}`)).reqToast({ showSuccess: false })

export const getPanCrawlTaskProgress = (taskId: string): ResponseBody<PanCrawlTaskProgress> =>
  reqResolve(request.get(`/api/pan-crawl/task/${taskId}/progress`)).reqToast({ showSuccess: false })

export const listPanCrawlResources = (params: ResourceListParams): ResponseBody<PaginationData<PanCrawlResourceItem>> =>
  reqResolve(request.get('/api/pan-crawl/resource', { params })).reqToast({ showSuccess: false })

export const getPanCrawlResource = (resourceId: string): ResponseBody<PanCrawlResourceItem> =>
  reqResolve(request.get(`/api/pan-crawl/resource/${resourceId}`)).reqToast({ showSuccess: false })
