/**
 * TaskForm - 网盘爬取任务创建表单
 */

import { defineComponent, ref } from 'vue'
import { Button, message } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'

export default defineComponent({
  name: 'TaskForm',
  setup() {
    const store = usePanCrawlStore()
    const mode = ref<'auto' | 'manual'>('manual')
    const keywords = ref('')
    const keywordLimit = ref<number | undefined>(undefined)
    const pageLimit = ref<number | undefined>(undefined)
    const searchSuffix = ref('4K 夸克网盘 百度网盘 阿里云盘')
    const remark = ref('')

    const handleSubmit = async () => {
      const payload: any = {
        mode: mode.value,
        searchSuffix: searchSuffix.value || undefined,
        remark: remark.value || undefined,
        keywordLimit: keywordLimit.value,
        pageLimit: pageLimit.value
      }

      if (mode.value === 'manual') {
        const list = keywords.value
          .split(/[\n,，]/)
          .map((item) => item.trim())
          .filter(Boolean)
        if (list.length === 0) {
          message.warning('手动模式下请填写关键词')
          return
        }
        payload.keywords = list
      }

      await store.submitCreateTask(payload)
    }

    return () => (
      <div class="pan-crawl-task-form">
        <div>任务模式：手动 / 自动 待完善表单控件</div>
        <Button type="primary" loading={store.submitting} onClick={handleSubmit}>
          提交任务
        </Button>
      </div>
    )
  }
})
