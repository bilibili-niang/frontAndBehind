import { defineComponent, ref, watch, computed } from 'vue'
import { Button, Input, Select, Switch, message } from '@pkg/ui'
import {
  type SearchProviderConfig,
  type AddSearchProviderParams,
  ADDABLE_PROVIDER_TYPES,
  BUILT_IN_PROVIDER_TYPES
} from '@/api/pan-crawl/search-provider'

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
    const type = ref<'serpapi' | 'bocha' | 'duckduckgo' | 'tgChannel'>('serpapi')
    const isEnabled = ref(true)
    const isDefault = ref(false)
    const priority = ref(0)
    const loading = ref(false)
    const isBuiltIn = computed(() => !!props.provider?.isBuiltIn)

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

    // DuckDuckGo 配置（内置 provider，无需 apiKey）
    const ddgRegion = ref<'cn' | 'us' | 'wt'>('cn')
    const ddgMaxResults = ref(10)
    const ddgTimeoutMs = ref(15000)

    // TG 网盘频道配置（内置 provider；mirrorBase 留空走 cron_config telegramChannelMirror 单一数据源）
    const tgChannels = ref('Netdisk_Movies, Aliyun_4K_Movies')
    const tgTimeoutMs = ref(20000)
    const tgMaxMessages = ref(20)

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

    const regionOptions = [
      { label: '中国 (cn)', value: 'cn' },
      { label: '海外 (us)', value: 'us' },
      { label: '全球 (wt)', value: 'wt' }
    ]

    // 新增 provider 时的可选 type（排除内置 type）
    const addableTypeOptions = [
      { label: 'SerpAPI', value: 'serpapi' },
      { label: '博查API', value: 'bocha' }
    ]

    // 编辑模式：含内置 type，但内置 type 的 select 禁用
    const editableTypeOptions = [
      ...addableTypeOptions,
      { label: 'DuckDuckGo（内置）', value: 'duckduckgo', disabled: true },
      { label: 'TG 网盘频道搜索（内置）', value: 'tgChannel', disabled: true }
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
        } else if (provider.type === 'duckduckgo') {
          ddgRegion.value = provider.config.region || 'cn'
          ddgMaxResults.value = provider.config.maxResults || 10
          ddgTimeoutMs.value = provider.config.timeoutMs || 15000
        } else if (provider.type === 'tgChannel') {
          tgChannels.value = (provider.config.channels || []).join(', ')
          tgTimeoutMs.value = provider.config.timeoutMs || 20000
          tgMaxMessages.value = provider.config.maxMessages || 20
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
      } else if (type.value === 'duckduckgo') {
        // DuckDuckGo 无需 apiKey
        config = {
          region: ddgRegion.value,
          maxResults: ddgMaxResults.value,
          timeoutMs: ddgTimeoutMs.value
        }
      } else if (type.value === 'tgChannel') {
        const channels = tgChannels.value.split(/[,，\s]+/).map((c) => c.trim().replace(/^@/, '')).filter(Boolean)
        if (channels.length === 0) {
          message.warning('请输入至少一个频道名')
          return
        }
        config = {
          channels,
          timeoutMs: tgTimeoutMs.value,
          maxMessages: tgMaxMessages.value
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
                onChange={(val: string) => { type.value = val as typeof type.value }}
                options={props.provider ? editableTypeOptions : addableTypeOptions}
                disabled={!!props.provider}
              />
              {isBuiltIn.value && (
                <div class="form-hint">此为内置 provider，type 不可修改</div>
              )}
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

            {type.value === 'duckduckgo' && (
              <div class="form-section">
                <h4>DuckDuckGo 配置（内置·免费·无 key）</h4>
                <div class="form-hint form-hint--muted">
                  DuckDuckGo HTML 端点公开访问，无需 apiKey，但限频严（单 IP 每分钟 ~20-30 次触发 CAPTCHA），适合开发调试使用
                </div>
                <div class="form-group">
                  <label>地区</label>
                  <Select value={ddgRegion.value} onChange={(val: string) => { ddgRegion.value = val as any }} options={regionOptions} />
                </div>
                <div class="form-group">
                  <label>最大结果数</label>
                  <Input type="number" v-model={ddgMaxResults.value} min={1} max={50} />
                </div>
                <div class="form-group">
                  <label>超时（毫秒）</label>
                  <Input type="number" v-model={ddgTimeoutMs.value} min={1000} max={60000} />
                </div>
              </div>
            )}

            {type.value === 'tgChannel' && (
              <div class="form-section">
                <h4>TG 网盘频道搜索配置（内置）</h4>
                <div class="form-hint form-hint--muted">
                  搜索订阅的 TG 网盘频道历史消息（t.me/s 站内检索，经 CF 反代）。反代地址读 cron_config telegramChannelMirror，此处无需配置
                </div>
                <div class="form-group">
                  <label>频道名（逗号分隔，不带 @）</label>
                  <Input type="textarea" v-model={tgChannels.value} placeholder="Netdisk_Movies, Aliyun_4K_Movies" />
                </div>
                <div class="form-group">
                  <label>单频道消息上限</label>
                  <Input type="number" v-model={tgMaxMessages.value} min={1} max={50} />
                </div>
                <div class="form-group">
                  <label>超时（毫秒）</label>
                  <Input type="number" v-model={tgTimeoutMs.value} min={5000} max={60000} />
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