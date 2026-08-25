/**
 * Pan Crawl Index - 网盘资源爬取管理主页
 */

import { defineComponent, onBeforeUnmount, watch } from 'vue'
import { Spin } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import TaskForm from './components/TaskForm'
import TaskProgress from './components/TaskProgress'
import ResourceTable from './components/ResourceTable'
import type { RouteMeta } from '@/router/routeMeta'

export const routeMeta: RouteMeta = {
  title: '网盘资源爬取',
  icon: 'Download',
  order: 20,
  requiresAuth: true,
  permission: 'panCrawl:view'
}

export default defineComponent({
  name: 'PanCrawlIndex',
  setup() {
    const store = usePanCrawlStore()

    watch(
      () => store.currentTaskId,
      (taskId) => {
        if (taskId) {
          store.startProgressPolling(taskId)
        }
      },
      { immediate: true }
    )

    onBeforeUnmount(() => {
      store.stopProgressPolling()
    })

    return () => (
      <div class="pan-crawl-page">
        <h2>网盘资源爬取管理</h2>

        <TaskForm />

        <TaskProgress />

        <ResourceTable />
      </div>
    )
  }
})
