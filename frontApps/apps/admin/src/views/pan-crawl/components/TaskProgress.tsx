/**
 * TaskProgress - 网盘爬取任务进度组件
 */

import { defineComponent } from 'vue'
import { Empty } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'

export default defineComponent({
  name: 'TaskProgress',
  setup() {
    const store = usePanCrawlStore()

    return () => (
      <div class="pan-crawl-task-progress">
        {!store.currentProgress
          ? <Empty description="暂无任务进度" />
          : (
            <div>
              <div>任务 ID：{store.currentProgress.taskId}</div>
              <div>状态：{store.currentProgress.status}</div>
              <div>总关键词：{store.currentProgress.totalKeywords}</div>
              <div>已处理：{store.currentProgress.processedKeywords}</div>
              <div>成功：{store.currentProgress.successCount}</div>
              <div>失败：{store.currentProgress.failCount}</div>
              <div>命中链接：{store.currentProgress.panLinkCount}</div>
            </div>
          )}
      </div>
    )
  }
})
