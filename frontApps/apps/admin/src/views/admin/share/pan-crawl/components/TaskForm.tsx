import { defineComponent, ref } from 'vue'
import { Button, Input, InputNumber, Select, message } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'

export default defineComponent({
  name: 'TaskForm',
  emits: ['cancel', 'created'],
  setup(_, { emit }) {
    const store = usePanCrawlStore()
    const mode = ref<'auto' | 'manual'>('manual')
    const keywords = ref('')
    const pageLimit = ref<number | undefined>(3)
    const searchSuffix = ref('4K 夸克网盘 百度网盘 阿里云盘')
    const remark = ref('')
    // auto 模式可视化配置
    // 2026-09-09 传参简化：关键词数量（后端写死 20）/ 冷却天数（写死 10 天）/ 搜索接口（恒走默认 provider）
    // 三个配置已从接口摘除，表单不再提供
    const keywordSources = ref<string[]>(['douban', 'maoyan'])
    const doubanTags = ref<string[]>(['热门'])

    const sourceOptions = [
      { label: '豆瓣', value: 'douban' },
      { label: '猫眼', value: 'maoyan' }
    ]
    const doubanTagOptions = [
      { label: '热门（电影）', value: '热门' },
      { label: '高分（电影）', value: '高分' },
      { label: '电视剧', value: '电视剧' },
      { label: '综艺', value: '综艺' }
    ]

    const handleSubmit = async () => {
      const payload: any = {
        mode: mode.value,
        searchSuffix: searchSuffix.value.trim() || undefined,
        remark: remark.value.trim() || undefined,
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
      } else {
        // 自动模式透传关键词来源 / 豆瓣标签
        payload.keywordSources = keywordSources.value.length ? keywordSources.value : undefined
        payload.doubanTags = doubanTags.value.length ? doubanTags.value : undefined
      }

      const res = await store.submitCreateTask(payload)
      if (res?.isSuccess()) {
        // 清空本轮手工输入；模式/后缀等配置保留，便于连续创建
        keywords.value = ''
        remark.value = ''
        emit('created')
      }
    }

    return () => (
      <div class="pan-crawl-task-form">
        <div class="pan-crawl-task-form__field">
          <span>任务模式</span>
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
          <div class="pan-crawl-task-form__field">
            <span>关键词</span>
            <Input
              type="textarea"
              v-model={keywords.value}
              rows={4}
              placeholder="输入关键词，每行一个，也支持逗号分隔"
            />
          </div>
        ) : (
          <div class="pan-crawl-form-grid">
            <label>
              <span>每个关键词页数</span>
              <InputNumber v-model={pageLimit.value} min={1} max={100} />
            </label>
            <label>
              <span>关键词来源（多选）</span>
              <Select
                mode="multiple"
                v-model={keywordSources.value}
                options={sourceOptions}
                placeholder="留空默认豆瓣+猫眼"
              />
            </label>
            <label>
              <span>豆瓣标签（多选，轮换）</span>
              <Select
                mode="multiple"
                v-model={doubanTags.value}
                options={doubanTagOptions}
                placeholder="留空默认热门"
              />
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
            <Input v-model={remark.value} placeholder="可选，将作为任务标题展示" />
          </label>
        </div>

        <div class="pan-crawl-task-form__actions">
          <Button onClick={() => emit('cancel')}>取消</Button>
          <Button type="primary" loading={store.submitting} onClick={handleSubmit}>创建任务</Button>
        </div>
      </div>
    )
  }
})
