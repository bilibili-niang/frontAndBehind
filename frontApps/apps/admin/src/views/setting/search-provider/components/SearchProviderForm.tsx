import { defineComponent, ref, watch } from 'vue'
import { Button, Input, Select, Switch, message } from '@pkg/ui'
import type { SearchProviderConfig, AddSearchProviderParams } from '@/api/pan-crawl/search-provider'

interface Props {
  provider?: SearchProviderConfig | null
  onSubmit: (data: AddSearchProviderParams) => Promise<void>
  onCancel: () => void
}

export default defineComponent({
  name: 'SearchProviderForm',
  props: {
    provider: {
      type: Object as () => SearchProviderConfig | null,
      default: null
    },
    onSubmit: {
      type: Function as unknown as () => (data: AddSearchProviderParams) => Promise<void>,
      required: true
    },
    onCancel: {
      type: Function as unknown as () => () => void,
      required: true
    }
  },
  setup(props) {
    const name = ref('')
    const type = ref<'serpapi' | 'bocha'>('serpapi')
    const isEnabled = ref(true)
    const isDefault = ref(false)
    const priority = ref(0)
    const loading = ref(false)

    // SerpAPI 配置
    const serpApiKey = ref('')
    const serpEndpoint = ref('https://serpapi.com/search.json')
    const serpEngine = ref('google')
    const serpLanguage = ref('zh-cn')
    const serpCountry = ref('cn')
    const serpNum = ref(10)

    // 博查API 配置
    const bochaApiKey = ref('')
    const bochaSearchType = ref<'web' | 'ai'>('web')
    // 默认 oneWeek：与后端 BochaApiProvider 默认一致（2026-08-28 step2）
    const bochaFreshness = ref<'noLimit' | 'oneDay' | 'oneWeek' | 'oneMonth' | 'oneYear'>('oneWeek')
    const bochaCount = ref(10)

    const engineOptions = [
      { label: 'Google', value: 'google' },
      { label: 'Bing', value: 'bing' },
      { label: '百度', value: 'baidu' }
    ]

    const searchTypeOptions = [
      { label: 'Web搜索', value: 'web' },
      { label: 'AI搜索', value: 'ai' }
    ]

    const freshnessOptions = [
      { label: '不限', value: 'noLimit' },
      { label: '一天内', value: 'oneDay' },
      { label: '一周内', value: 'oneWeek' },
      { label: '一月内', value: 'oneMonth' },
      { label: '一年内', value: 'oneYear' }
    ]

    // 初始化表单数据
    watch(() => props.provider, (provider) => {
      if (provider) {
        name.value = provider.name
        type.value = provider.type
        isEnabled.value = provider.isEnabled
        isDefault.value = provider.isDefault
        priority.value = provider.priority

        if (provider.type === 'serpapi') {
          serpApiKey.value = provider.config.apiKey || ''
          serpEndpoint.value = provider.config.endpoint || 'https://serpapi.com/search.json'
          serpEngine.value = provider.config.engine || 'google'
          serpLanguage.value = provider.config.language || 'zh-cn'
          serpCountry.value = provider.config.country || 'cn'
          serpNum.value = provider.config.num || 10
        } else if (provider.type === 'bocha') {
          bochaApiKey.value = provider.config.apiKey || ''
          bochaSearchType.value = provider.config.searchType || 'web'
          // 旧记录若无 freshness 字段则视为 noLimit（保留历史默认），新创建走 oneWeek
          bochaFreshness.value = provider.config.freshness || 'noLimit'
          bochaCount.value = provider.config.count || 10
        }
      }
    }, { immediate: true })

    const handleSubmit = async () => {
      if (!name.value.trim()) {
        message.warning('请输入名称')
        return
      }

      let config: Record<string, any> = {}
      if (type.value === 'serpapi') {
        if (!serpApiKey.value.trim()) {
          message.warning('请输入 SerpAPI Key')
          return
        }
        config = {
          apiKey: serpApiKey.value.trim(),
          endpoint: serpEndpoint.value.trim(),
          engine: serpEngine.value,
          language: serpLanguage.value,
          country: serpCountry.value,
          num: serpNum.value
        }
      } else if (type.value === 'bocha') {
        if (!bochaApiKey.value.trim()) {
          message.warning('请输入博查API Key')
          return
        }
        config = {
          apiKey: bochaApiKey.value.trim(),
          searchType: bochaSearchType.value,
          freshness: bochaFreshness.value,
          count: bochaCount.value
        }
      }

      loading.value = true
      try {
        await props.onSubmit({
          name: name.value.trim(),
          type: type.value,
          isEnabled: isEnabled.value,
          isDefault: isDefault.value,
          priority: priority.value,
          config
        })
      } finally {
        loading.value = false
      }
    }

    return () => (
      <div class="search-provider-form-overlay">
        <div class="search-provider-form">
          <div class="search-provider-form__header">
            <h3>{props.provider ? '编辑搜索接口' : '添加搜索接口'}</h3>
            <button class="search-provider-form__close" onClick={props.onCancel}>×</button>
          </div>

          <div class="search-provider-form__body">
            <div class="form-group">
              <label>名称</label>
              <Input v-model={name.value} placeholder="例如：我的SerpAPI" />
            </div>

            <div class="form-group">
              <label>接口类型</label>
              <Select
                value={type.value}
                onChange={(val: string) => { type.value = val as 'serpapi' | 'bocha' }}
                options={[
                  { label: 'SerpAPI', value: 'serpapi' },
                  { label: '博查API', value: 'bocha' }
                ]}
                disabled={!!props.provider}
              />
            </div>

            <div class="form-group">
              <label>启用状态</label>
              <Switch v-model:checked={isEnabled.value} />
            </div>

            <div class="form-group">
              <label>设为默认</label>
              <Switch v-model:checked={isDefault.value} />
            </div>

            <div class="form-group">
              <label>优先级（数字越小优先级越高）</label>
              <Input type="number" v-model={priority.value} min={0} />
            </div>

            {type.value === 'serpapi' && (
              <div class="form-section">
                <h4>SerpAPI 配置</h4>
                <div class="form-group">
                  <label>API Key</label>
                  <Input v-model={serpApiKey.value} placeholder="请输入 SerpAPI Key" />
                </div>
                <div class="form-group">
                  <label>接口地址</label>
                  <Input v-model={serpEndpoint.value} placeholder="https://serpapi.com/search.json" />
                </div>
                <div class="form-group">
                  <label>搜索引擎</label>
                  <Select value={serpEngine.value} onChange={(val: string) => { serpEngine.value = val }} options={engineOptions} />
                </div>
                <div class="form-group">
                  <label>语言</label>
                  <Input v-model={serpLanguage.value} placeholder="zh-cn" />
                </div>
                <div class="form-group">
                  <label>国家</label>
                  <Input v-model={serpCountry.value} placeholder="cn" />
                </div>
                <div class="form-group">
                  <label>每页结果数</label>
                  <Input type="number" v-model={serpNum.value} min={1} max={20} />
                </div>
              </div>
            )}

            {type.value === 'bocha' && (
              <div class="form-section">
                <h4>博查API 配置</h4>
                <div class="form-group">
                  <label>API Key</label>
                  <Input v-model={bochaApiKey.value} placeholder="请输入博查API Key（sk-开头）" />
                </div>
                <div class="form-group">
                  <label>搜索类型</label>
                  <Select value={bochaSearchType.value} onChange={(val: string) => { bochaSearchType.value = val as 'web' | 'ai' }} options={searchTypeOptions} />
                </div>
                <div class="form-group">
                  <label>时间范围</label>
                  <Select value={bochaFreshness.value} onChange={(val: string) => { bochaFreshness.value = val as any }} options={freshnessOptions} />
                </div>
                <div class="form-group">
                  <label>返回结果数</label>
                  <Input type="number" v-model={bochaCount.value} min={1} max={50} />
                </div>
              </div>
            )}
          </div>

          <div class="search-provider-form__footer">
            <Button onClick={props.onCancel}>取消</Button>
            <Button type="primary" loading={loading.value} onClick={handleSubmit}>
              {props.provider ? '保存' : '添加'}
            </Button>
          </div>
        </div>
      </div>
    )
  }
})