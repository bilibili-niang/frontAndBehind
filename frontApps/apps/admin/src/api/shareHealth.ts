/**
 * 资源健康度日报 API（R11）
 *
 * 管理端两个只读接口，契约对齐 ShareHealthController：
 *   GET /api/admin/share-health/latest    最新快照（无快照时现场采集，persisted=false）
 *   GET /api/admin/share-health/snapshots 趋势分页（records/total/current/size/pages）
 * 来源：.docs/09-10/攒点工具需求开发文档.md §3.2
 */
import { reqResolve } from '@pkg/utils'
import request from '@/api/request'
import type { RequestPagination, ResponseBody, PaginationData } from '@/api/request'

// ============ 类型定义 ============

/** 与后端 ShareHealthService.HealthMetrics 同构（口径冻结见开发文档 §3.1） */
export interface HealthMetrics {
  total: number
  bySourceType: { crawl: number; manual: number }
  byPlatform: Array<{ platform: string; total: number; valid: number; hasTree: number; hasMeta: number }>
  linkStatus: { unchecked: number; valid: number; invalid: number; error: number }
  rates: {
    /** 失效率 */
    invalidRate: number
    /** 有码率 */
    extractRate: number
    /** 建树率 */
    treeRate: number
    /** TMDB 覆盖率 */
    tmdbRate: number
  }
  gaps: {
    /** TMDB 缺失（非手动匹配） */
    tmdbMissing: number
    /** notFound 超期（>7 天） */
    notFoundStale: number
    /** 活链无文件树 */
    liveNoTree: number
  }
}

export interface ShareHealthSnapshot {
  id: string
  statDate: string
  metrics: HealthMetrics
  createdAt: string
}

export interface LatestSnapshot {
  statDate: string
  metrics: HealthMetrics
  /** false = 尚无落库快照，当前为实时采集值 */
  persisted: boolean
}

export interface SnapshotListParams extends Partial<RequestPagination> {}

// ============ 健康度 API ============

export const getLatestShareHealth = (): ResponseBody<LatestSnapshot> =>
  reqResolve(request.get('/api/admin/share-health/latest')).reqToast({ showSuccess: false })

export const listShareHealthSnapshots = (
  params: SnapshotListParams
): ResponseBody<PaginationData<ShareHealthSnapshot>> =>
  reqResolve(request.get('/api/admin/share-health/snapshots', { params })).reqToast({ showSuccess: false })
