/**
 * Pan Crawl Pinia Store
 *
 * 管理网盘资源爬取任务、进度轮询与结果列表
 */

import { defineStore } from 'pinia'
import {
  createPanCrawlTask,
  getPanCrawlTask,
  getPanCrawlTaskProgress,
  listPanCrawlResources,
  getPanCrawlResource,
  type PanCrawlTaskItem,
  type PanCrawlTaskProgress,
  type PanCrawlResourceItem,
  type CreatePanCrawlTaskParams,
  type ResourceListParams
} from '@/api/pan-crawl'

interface PanCrawlState {
  taskList: PanCrawlTaskItem[]
  taskTotal: number
  taskCurrent: number
  taskSize: number
  currentTaskId: string | null
  currentTask: PanCrawlTaskItem | null
  currentProgress: PanCrawlTaskProgress | null
  resources: PanCrawlResourceItem[]
  resourceTotal: number
  resourceCurrent: number
  resourceSize: number
  currentResource: PanCrawlResourceItem | null
  taskListLoading: boolean
  resourceListLoading: boolean
  submitting: boolean
  progressTimer: ReturnType<typeof setInterval> | null
}

export const usePanCrawlStore = defineStore('pan-crawl', {
  state: (): PanCrawlState => ({
    taskList: [],
    taskTotal: 0,
    taskCurrent: 1,
    taskSize: 20,
    currentTaskId: null,
    currentTask: null,
    currentProgress: null,
    resources: [],
    resourceTotal: 0,
    resourceCurrent: 1,
    resourceSize: 20,
    currentResource: null,
    taskListLoading: false,
    resourceListLoading: false,
    submitting: false,
    progressTimer: null
  }),

  actions: {
    async fetchTaskList(params: Record<string, any> = {}) {
      this.taskListLoading = true
      try {
        const res = await listPanCrawlResources({
          current: this.taskCurrent,
          size: this.taskSize,
          ...params
        } as any)
        if (res.success) {
          // 当前接口复用的是 resource 列表，这里先保持任务列表 API 可扩展
          this.taskList = (res.data?.records || []) as any
          this.taskTotal = res.data?.total || 0
          this.taskCurrent = res.data?.current || 1
          this.taskSize = res.data?.size || 20
        }
      } finally {
        this.taskListLoading = false
      }
    },

    async submitCreateTask(data: CreatePanCrawlTaskParams) {
      this.submitting = true
      try {
        const res = await createPanCrawlTask(data)
        if (res.success && res.data?.id) {
          this.currentTaskId = res.data.id
          this.currentTask = res.data
        }
        return res
      } finally {
        this.submitting = false
      }
    },

    async fetchTask(taskId: string) {
      const res = await getPanCrawlTask(taskId)
      if (res.success) {
        this.currentTaskId = taskId
        this.currentTask = res.data
      }
      return res.data
    },

    async fetchProgress(taskId: string) {
      const res = await getPanCrawlTaskProgress(taskId)
      if (res.success) {
        this.currentProgress = res.data
      }
      return res.data
    },

    startProgressPolling(taskId: string) {
      this.stopProgressPolling()
      this.currentTaskId = taskId
      this.progressTimer = setInterval(async () => {
        try {
          const progress = await this.fetchProgress(taskId)
          if (progress && ['success', 'failed', 'canceled'].includes(progress.status)) {
            this.stopProgressPolling()
          }
        } catch {
          // 轮询失败时不做阻断
        }
      }, 3000)
    },

    stopProgressPolling() {
      if (this.progressTimer) {
        clearInterval(this.progressTimer)
        this.progressTimer = null
      }
    },

    async fetchResources(params: ResourceListParams = {}) {
      this.resourceListLoading = true
      try {
        const res = await listPanCrawlResources({
          current: this.resourceCurrent,
          size: this.resourceSize,
          ...params
        })
        if (res.success) {
          this.resources = res.data?.records || []
          this.resourceTotal = res.data?.total || 0
          this.resourceCurrent = res.data?.current || 1
          this.resourceSize = res.data?.size || 20
        }
      } finally {
        this.resourceListLoading = false
      }
    },

    async fetchResource(resourceId: string) {
      const res = await getPanCrawlResource(resourceId)
      if (res.success) {
        this.currentResource = res.data
      }
      return res.data
    }
  }
})
