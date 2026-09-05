import { computed, defineComponent } from 'vue'
import { Empty, Tag } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import { CRAWL_STATUS_TAG_LABEL } from '@/constants/crawl'

export default defineComponent({
  name: 'TaskProgress',
  setup() {
    const store = usePanCrawlStore()
    const percent = computed(() => {
      const progress = store.currentProgress
      if (!progress || !progress.totalKeywords) return 0
      return Math.min(100, Math.round((progress.processedKeywords / progress.totalKeywords) * 100))
    })
    // 任务标识：优先备注，其次模式名（taskId 属调试字段，不在界面裸奔）
    const taskTitle = computed(() => {
      const task = store.currentTask
      if (!task) return ''
      return task.remark || `${task.mode === 'manual' ? '手动关键词' : '自动模式'}任务`
    })
    const running = computed(() => {
      const status = store.currentProgress?.status
      return status === 'running' || status === 'pending'
    })

    return () => (
      <section class="pan-crawl-panel pan-crawl-task-progress">
        {!store.currentProgress ? <Empty description="选择任务查看进度" /> : (() => {
          const progress = store.currentProgress
          const status = CRAWL_STATUS_TAG_LABEL[progress.status] || { label: progress.status, color: 'default' }
          return (
            <>
              <div class="pan-crawl-panel__heading">
                <div>
                  <h3>{taskTitle.value}</h3>
                  {store.currentTask && (
                    <p class="pan-crawl-muted">创建于 {new Date(store.currentTask.createdAt).toLocaleString()}</p>
                  )}
                </div>
                <Tag color={status.color}>{status.label}</Tag>
              </div>
              <progress class="pan-crawl-progress" max="100" value={percent.value}>{percent.value}%</progress>
              <div class="pan-crawl-stat-grid">
                <div><span>关键词进度</span><strong>{progress.processedKeywords} / {progress.totalKeywords}</strong></div>
                <div><span>成功</span><strong>{progress.successCount}</strong></div>
                <div><span>失败</span><strong>{progress.failCount}</strong></div>
                <div><span>提取</span><strong>{progress.extractedCount}</strong></div>
                <div><span>新增</span><strong>{progress.importedCount}</strong></div>
                <div><span>去重</span><strong>{progress.duplicateCount}</strong></div>
              </div>
              {store.currentTask?.errorMessage && <p class="pan-crawl-error">{store.currentTask.errorMessage}</p>}
              {!store.currentTask?.errorMessage && running.value && (
                <p class="pan-crawl-muted">任务执行中，进度实时更新。</p>
              )}
              {!store.currentTask?.errorMessage && progress.status === 'success' && progress.successCount > 0 && progress.extractedCount === 0 && progress.importedCount === 0 && progress.duplicateCount === 0 && (
                <p class="pan-crawl-muted">本轮无新增资源，建议调整关键词来源或冷却天数。</p>
              )}
            </>
          )
        })()}
      </section>
    )
  }
})
