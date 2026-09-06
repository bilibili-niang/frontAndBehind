import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { Button, Drawer, Empty, Pagination, Spin, Tag } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import TaskForm from './components/TaskForm'
import TaskProgress from './components/TaskProgress'
import ResourceTable from './components/ResourceTable'
import { formatTaskTime, getTaskTitle } from './taskDisplay'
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

const RUNNING_STATUSES = ['pending', 'running']

export default defineComponent({
  name: 'PanCrawlIndex',
  setup() {
    const store = usePanCrawlStore()
    const createOpen = ref(false)

    onMounted(async () => {
      await store.fetchTaskList()
      // 优先定位执行中/等待中的任务，否则选最新一条
      const initial = store.taskList.find(task => RUNNING_STATUSES.includes(task.status)) || store.taskList[0]
      if (initial) {
        await store.selectTask(initial.id, initial)
      }
    })

    const selectTask = (taskId: string) => store.selectTask(taskId)

    const changeTaskPage = async (current: number) => {
      // 页码随请求传入，成功后才由响应回写 store，失败时页码与列表保持一致
      await store.fetchTaskList({ current })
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
            <p>创建任务后在同一页面跟踪进度，结果按任务独立保存。</p>
          </div>
          <Button type="primary" onClick={() => { createOpen.value = true }}>创建爬取任务</Button>
        </div>

        <Drawer
          title="创建爬取任务"
          width={520}
          open={createOpen.value}
          onClose={() => { createOpen.value = false }}
          rootClassName="pan-crawl-create-drawer"
        >
          <TaskForm
            onCancel={() => { createOpen.value = false }}
            onCreated={() => { createOpen.value = false }}
          />
        </Drawer>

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
                        <span class="pan-crawl-task-item__head">
                          <span class="pan-crawl-task-item__title">{getTaskTitle(task)}</span>
                          <Tag
                            class={{ 'pan-crawl-task-item__status': true, 'is-running': task.status === 'running' }}
                            color={status.color}
                          >
                            {status.label}
                          </Tag>
                        </span>
                        <span class="pan-crawl-task-item__meta">
                          <span>{formatTaskTime(task.createdAt)}</span>
                          <span>提取 {task.extractedCount} · 新增 {task.importedCount}</span>
                        </span>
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
