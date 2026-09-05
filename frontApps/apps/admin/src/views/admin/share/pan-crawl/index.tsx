import { defineComponent, onBeforeUnmount, onMounted } from 'vue'
import { Empty, Pagination, Spin, Tag } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import TaskForm from './components/TaskForm'
import TaskProgress from './components/TaskProgress'
import ResourceTable from './components/ResourceTable'
import type { RouteMeta } from '@/router/routeMeta'
import { CRAWL_STATUS_TAG_LABEL } from '@/constants/crawl'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '网盘资源爬取',
  icon: 'Download',
  order: 0,
  requiresAuth: true,
  permission: 'share:manage'
}

export default defineComponent({
  name: 'PanCrawlIndex',
  setup() {
    const store = usePanCrawlStore()

    onMounted(async () => {
      await store.fetchTaskList()
      if (store.taskList[0]) {
        await store.selectTask(store.taskList[0].id, store.taskList[0])
      }
    })

    const selectTask = (taskId: string) => store.selectTask(taskId)

    const changeTaskPage = async (current: number) => {
      store.taskCurrent = current
      await store.fetchTaskList()
      // 翻页后自动选中该页第一个任务，保持右侧详情始终有内容
      if (store.taskList[0]) {
        await store.selectTask(store.taskList[0].id, store.taskList[0])
      }
    }

    onBeforeUnmount(() => {
      store.stopProgressPolling()
      store.clearRealtimeSubscriptions()
    })

    return () => (
      <div class="pan-crawl-page">
        <div class="pan-crawl-page__header">
          <div>
            <h2>网盘资源爬取</h2>
            <p>创建任务后，在同一页面跟踪进度并查看本次任务结果。</p>
          </div>
          <Tag color="blue">任务管理</Tag>
        </div>

        <TaskForm />

        <div class="pan-crawl-workspace">
          <section class="pan-crawl-panel pan-crawl-task-list">
            <div class="pan-crawl-panel__heading">
              <div>
                <h3>任务记录</h3>
                <p class="pan-crawl-muted">共 {store.taskTotal} 个任务</p>
              </div>
            </div>
            <Spin spinning={store.taskListLoading}>
              {store.taskList.length === 0 ? <Empty description="还没有爬取任务" /> : (
                <div class="pan-crawl-task-list__items">
                  {store.taskList.map(task => {
                    const status = CRAWL_STATUS_TAG_LABEL[task.status] || { label: task.status, color: 'default' }
                    return (
                      <button
                        key={task.id}
                        type="button"
                        class={{ 'pan-crawl-task-item': true, 'is-active': store.activeTaskId === task.id }}
                        onClick={() => selectTask(task.id)}
                      >
                        <span class="pan-crawl-task-item__title">{task.remark || `${task.mode === 'manual' ? '手动' : '自动'}任务`}</span>
                        <Tag color={status.color}>{status.label}</Tag>
                        <span class="pan-crawl-task-item__meta">{new Date(task.createdAt).toLocaleString()}</span>
                        <span class="pan-crawl-task-item__meta">提取 {task.extractedCount} / 新增 {task.importedCount} / 去重 {task.duplicateCount}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </Spin>
            {store.taskTotal > store.taskSize && (
              <Pagination
                class="pan-crawl-task-list__pagination"
                current={store.taskCurrent}
                pageSize={store.taskSize}
                total={store.taskTotal}
                size="small"
                simple
                onChange={changeTaskPage}
              />
            )}
          </section>

          <div class="pan-crawl-detail">
            <TaskProgress />
            <ResourceTable />
          </div>
        </div>
      </div>
    )
  }
})
