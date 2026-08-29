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
  extractedCount: number
  importedCount: number
  duplicateCount: number
  providerId: string | null
  keywordSources: string[] | null
  doubanTags: string[] | null
  cooldownDays: number | null
  autoImport: boolean
  categoryId: string | null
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
  extractedCount: number
  importedCount: number
  duplicateCount: number
  updatedAt: string
}

export interface PanCrawlResourceItem {
  id: string
  taskId: string | null
  title: string
  url: string
  platform: string
  source: string | null
  searchQuery: string | null
  sourceType: string
  status: number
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
  providerId?: string
  keywordSources?: Array<'douban' | 'maoyan'>
  doubanTags?: Array<'热门' | '高分' | '电视剧' | '综艺'>
  cooldownDays?: number
  autoImport?: boolean
  categoryId?: string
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
