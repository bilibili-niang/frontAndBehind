import { computed, defineComponent } from 'vue'
import { Empty, Spin, Tag } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import { CRAWL_STATUS_TAG_LABEL } from '@/constants/crawl'
import { formatTaskTime, getTaskTitle } from '../taskDisplay'

export default defineComponent({
  name: 'TaskProgress',
  setup() {
    const store = usePanCrawlStore()
    const percent = computed(() => {
      const progress = store.currentProgress
      if (!progress || !progress.totalKeywords) return 0
      return Math.min(100, Math.round((progress.processedKeywords / progress.totalKeywords) * 100))
    })
    const running = computed(() => {
      const status = store.currentProgress?.status
      return status === 'running' || status === 'pending'
    })

    return () => {
      if (!store.activeTaskId) {
        return (
          <section class="pan-crawl-panel pan-crawl-task-progress">
            <Empty description="在左侧选择任务查看进度" />
          </section>
        )
      }
      // 选中任务但进度尚未返回时显示加载中，避免闪现空态
      if (!store.currentProgress) {
        return (
          <section class="pan-crawl-panel pan-crawl-task-progress">
            <div class="pan-crawl-progress-loading"><Spin /></div>
          </section>
        )
      }

      const progress = store.currentProgress
      const status = CRAWL_STATUS_TAG_LABEL[progress.status] || { label: progress.status, color: 'default' }
      const stats = [
        { label: '新增', value: progress.importedCount, tone: progress.importedCount > 0 ? 'is-success' : '' },
        { label: '提取', value: progress.extractedCount, tone: '' },
        { label: '去重', value: progress.duplicateCount, tone: '' },
        // 口径 = 成功执行完的关键词个数（非资源数）：全部关键词执行成功但零提取时，与「共 0 条资源」并不矛盾
        { label: '关键词成功', value: progress.successCount, tone: '' },
        { label: '关键词失败', value: progress.failCount, tone: progress.failCount > 0 ? 'is-danger' : '' }
      ]

      return (
        <section class="pan-crawl-panel pan-crawl-task-progress">
          <div class="pan-crawl-panel__heading">
            <div>
              <h3>{store.currentTask ? getTaskTitle(store.currentTask) : '任务详情'}</h3>
              {store.currentTask && (
                <p class="pan-crawl-muted">创建于 {formatTaskTime(store.currentTask.createdAt)}</p>
              )}
            </div>
            <Tag color={status.color}>{status.label}</Tag>
          </div>
          {progress.totalKeywords > 0 && (
            <div class="pan-crawl-progress-line">
              <progress class="pan-crawl-progress" max="100" value={percent.value} />
              <span class="pan-crawl-progress-line__text">
                关键词 {progress.processedKeywords}/{progress.totalKeywords} · {percent.value}%
              </span>
            </div>
          )}
          <div class="pan-crawl-stat-strip">
            {stats.map(stat => (
              <div key={stat.label} class={{ 'pan-crawl-stat-strip__item': true, [stat.tone]: !!stat.tone }}>
                <span>{stat.label}</span>
                <strong>{stat.value}</strong>
              </div>
            ))}
          </div>
          {store.currentTask?.errorMessage && <p class="pan-crawl-error">{store.currentTask.errorMessage}</p>}
          {!store.currentTask?.errorMessage && running.value && (
            <p class="pan-crawl-muted">任务执行中，进度实时更新。</p>
          )}
          {!store.currentTask?.errorMessage && progress.status === 'success' && progress.successCount > 0 && progress.extractedCount === 0 && progress.importedCount === 0 && progress.duplicateCount === 0 && (
            <p class="pan-crawl-muted">本轮无新增资源，建议调整关键词来源或冷却天数。</p>
          )}
        </section>
      )
    }
  }
})
