import { defineComponent, ref } from 'vue'
import { Button, Input, message } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'

export default defineComponent({
  name: 'TaskForm',
  setup() {
    const store = usePanCrawlStore()
    const mode = ref<'auto' | 'manual'>('manual')
    const keywords = ref('')
    const keywordLimit = ref<number | undefined>(10)
    const pageLimit = ref<number | undefined>(3)
    const searchSuffix = ref('4K 夸克网盘 百度网盘 阿里云盘')
    const remark = ref('')

    const handleSubmit = async () => {
      const payload: any = {
        mode: mode.value,
        searchSuffix: searchSuffix.value.trim() || undefined,
        remark: remark.value.trim() || undefined,
        keywordLimit: keywordLimit.value,
        pageLimit: pageLimit.value
      }

      if (mode.value === 'manual') {
        const list = keywords.value
          .split(/[\n,，]/)
          .map(item => item.trim())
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
      <section class="pan-crawl-panel pan-crawl-task-form">
        <div class="pan-crawl-panel__heading">
          <div>
            <h3>新建爬取任务</h3>
            <p>创建后会自动选中任务，结果按任务独立保存。</p>
          </div>
          <div class="pan-crawl-mode-switch" role="tablist" aria-label="任务模式">
            <button
              class={{ 'pan-crawl-mode-switch__item': true, 'is-active': mode.value === 'manual' }}
              type="button"
              onClick={() => { mode.value = 'manual' }}
            >手动关键词</button>
            <button
              class={{ 'pan-crawl-mode-switch__item': true, 'is-active': mode.value === 'auto' }}
              type="button"
              onClick={() => { mode.value = 'auto' }}
            >自动模式</button>
          </div>
        </div>

        {mode.value === 'manual' ? (
          <Input
            type="textarea"
            v-model={keywords.value}
            rows={4}
            placeholder="输入关键词，每行一个，也支持逗号分隔"
          />
        ) : (
          <div class="pan-crawl-form-grid">
            <label>
              <span>关键词数量</span>
              <Input type="number" v-model={keywordLimit.value} min={1} />
            </label>
            <label>
              <span>每个关键词页数</span>
              <Input type="number" v-model={pageLimit.value} min={1} />
            </label>
          </div>
        )}

        <div class="pan-crawl-form-grid">
          <label>
            <span>搜索后缀</span>
            <Input v-model={searchSuffix.value} placeholder="例如：4K 夸克网盘" />
          </label>
          <label>
            <span>备注</span>
            <Input v-model={remark.value} placeholder="可选" />
          </label>
        </div>

        <div class="pan-crawl-panel__actions">
          <Button type="primary" loading={store.submitting} onClick={handleSubmit}>创建任务</Button>
        </div>
      </section>
    )
  }
})
