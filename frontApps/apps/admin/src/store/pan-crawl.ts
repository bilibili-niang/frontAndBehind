/**
 * Pan Crawl Pinia Store
 *
 * 管理网盘资源爬取任务、进度轮询与结果列表
 */

import { defineStore } from 'pinia'
import { realtimeClient, type RealtimeEvent } from '@/services/realtimeClient'
import {
  listPanCrawlTasks,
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
  realtimeUnsubscribers: Array<() => void>
  realtimeConnected: boolean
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
    progressTimer: null,
    realtimeUnsubscribers: [],
    realtimeConnected: false
  }),

  actions: {
    async fetchTaskList(params: Record<string, any> = {}) {
      this.taskListLoading = true
      try {
        const res = await listPanCrawlTasks({
          current: this.taskCurrent,
          size: this.taskSize,
          ...params
        })
        if (res?.isSuccess()) {
          const data = res.getData()
          this.taskList = data?.records || []
          this.taskTotal = data?.total || 0
          this.taskCurrent = data?.current || 1
          this.taskSize = data?.size || 20
        }
      } finally {
        this.taskListLoading = false
      }
    },

    async submitCreateTask(data: CreatePanCrawlTaskParams) {
      this.submitting = true
      try {
        const res = await createPanCrawlTask(data)
        if (res?.isSuccess()) {
          const data = res.getData()
          if (data?.id) {
            await this.selectTask(data.id, data)
            await this.fetchTaskList()
          }
        }
        return res
      } finally {
        this.submitting = false
      }
    },

    clearRealtimeSubscriptions() {
      this.realtimeUnsubscribers.forEach(unsubscribe => unsubscribe())
      this.realtimeUnsubscribers = []
      this.realtimeConnected = false
    },

    subscribeTaskRealtime(taskId: string) {
      this.clearRealtimeSubscriptions()
      const handleProgress = (event: RealtimeEvent<PanCrawlTaskProgress>) => {
        this.currentProgress = event.data
        this.currentTask = this.currentTask ? { ...this.currentTask, ...event.data } : this.currentTask
      }
      const handleResource = () => {
        void this.fetchResources({ taskId })
      }
      const handleFinished = async (event: RealtimeEvent<PanCrawlTaskProgress>) => {
        this.currentProgress = event.data
        this.stopProgressPolling()
        await this.fetchTask(taskId)
        await this.fetchResources({ taskId })
      }
      this.realtimeUnsubscribers = [
        realtimeClient.subscribe(`pan-crawl:task:${taskId}:progress`, handleProgress),
        realtimeClient.subscribe(`pan-crawl:task:${taskId}:status`, handleProgress),
        realtimeClient.subscribe(`pan-crawl:task:${taskId}:resource`, handleResource),
        realtimeClient.subscribe(`pan-crawl:task:${taskId}:finished`, handleFinished)
      ]
      this.realtimeConnected = true
    },

    async selectTask(taskId: string, task?: PanCrawlTaskItem) {
      this.stopProgressPolling()
      this.clearRealtimeSubscriptions()
      this.currentTaskId = taskId
      this.currentTask = task || null
      this.currentProgress = null
      this.resources = []
      this.resourceTotal = 0
      if (!task) await this.fetchTask(taskId)
      await this.fetchProgress(taskId)
      await this.fetchResources({ taskId })
      this.subscribeTaskRealtime(taskId)
      if (this.currentProgress && !['success', 'failed', 'canceled'].includes(this.currentProgress.status) && realtimeClient.getState() !== 'open') {
        this.startProgressPolling(taskId)
      }
    },

    async fetchTask(taskId: string) {
      const res = await getPanCrawlTask(taskId)
      if (res?.isSuccess()) {
        this.currentTaskId = taskId
        this.currentTask = res.getData()
      }
      return res?.getData() || null
    },

    async fetchProgress(taskId: string) {
      const res = await getPanCrawlTaskProgress(taskId)
      if (res?.isSuccess()) {
        this.currentProgress = res.getData()
      }
      return res?.getData() || null
    },

    startProgressPolling(taskId: string) {
      this.stopProgressPolling()
      this.currentTaskId = taskId
      this.progressTimer = setInterval(async () => {
        try {
          const progress = await this.fetchProgress(taskId)
          if (progress && ['success', 'failed', 'canceled'].includes(progress.status)) {
            this.stopProgressPolling()
            await this.fetchTask(taskId)
            await this.fetchResources({ taskId })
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
        if (res?.isSuccess()) {
          const data = res.getData()
          this.resources = data?.records || []
          this.resourceTotal = data?.total || 0
          this.resourceCurrent = data?.current || 1
          this.resourceSize = data?.size || 20
        }
      } finally {
        this.resourceListLoading = false
      }
    },

    async fetchResource(resourceId: string) {
      const res = await getPanCrawlResource(resourceId)
      if (res?.isSuccess()) {
        this.currentResource = res.getData()
      }
      return res?.getData() || null
    }
  }
})
