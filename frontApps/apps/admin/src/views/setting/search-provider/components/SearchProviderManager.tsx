import { defineComponent, ref, onMounted } from 'vue'
import { Button, message, Switch, Tag, Tooltip } from '@pkg/ui'
import { commonDelete } from '@pkg/utils'
import { usePanCrawlStore } from '@/store/pan-crawl'
import {
  listSearchProviders,
  addSearchProvider,
  updateSearchProvider,
  deleteSearchProvider,
  setDefaultSearchProvider,
  toggleSearchProvider,
  testSearchProvider,
  type SearchProviderConfig,
  type AddSearchProviderParams
} from '@/api/pan-crawl/search-provider'
import SearchProviderForm from './SearchProviderForm'

export default defineComponent({
  name: 'SearchProviderManager',
  setup() {
    const store = usePanCrawlStore()
    const providers = ref<SearchProviderConfig[]>([])
    const loading = ref(false)
    const showForm = ref(false)
    const editingProvider = ref<SearchProviderConfig | null>(null)
    const testingId = ref<string | null>(null)

    const fetchProviders = async () => {
      loading.value = true
      try {
        const res = await listSearchProviders()
        if (res?.isSuccess()) {
          providers.value = res.getData() || []
        }
      } finally {
        loading.value = false
      }
    }

    onMounted(fetchProviders)

    const handleAdd = () => {
      editingProvider.value = null
      showForm.value = true
    }

    const handleEdit = (provider: SearchProviderConfig) => {
      editingProvider.value = provider
      showForm.value = true
    }

    const handleDelete = (provider: SearchProviderConfig) => {
      // commonDelete：确认 + 高危防线统一；成功/失败提示由 api 层 reqToast 负责（successMsg 静默防双弹）
      commonDelete(
        { name: provider.name, id: provider.id, tip: '删除搜索接口', successMsg: '' },
        deleteSearchProvider,
        fetchProviders
      )
    }

    const handleSetDefault = async (id: string) => {
      await setDefaultSearchProvider(id)
      await fetchProviders()
    }

    const handleToggle = async (id: string, isEnabled: boolean) => {
      await toggleSearchProvider(id, isEnabled)
      await fetchProviders()
    }

    const handleTest = async (id: string) => {
      testingId.value = id
      try {
        const res = await testSearchProvider(id)
        if (res?.isSuccess()) {
          const data = res.getData()
          if (data?.success) {
            message.success(data.message)
          } else {
            message.error(data?.message || '测试失败')
          }
        } else {
          message.error('测试请求失败')
        }
      } catch (e: any) {
        message.error(e?.message || '测试失败')
      } finally {
        testingId.value = null
      }
    }

    const handleFormSubmit = async (data: AddSearchProviderParams) => {
      if (editingProvider.value) {
        // 内置 provider 不允许改 type，但后端已校验，这里再过滤一次
        const submitData: any = { ...data }
        if (editingProvider.value.isBuiltIn) {
          delete submitData.type
        }
        await updateSearchProvider(editingProvider.value.id, submitData)
      } else {
        await addSearchProvider(data)
      }
      showForm.value = false
      await fetchProviders()
    }

    const handleFormCancel = () => {
      showForm.value = false
      editingProvider.value = null
    }

    const PROVIDER_TYPE_LABEL: Record<string, string> = {
      serpapi: 'SerpAPI',
      bocha: '博查API',
      duckduckgo: 'DuckDuckGo'
    }

    const PROVIDER_TYPE_DESC: Record<string, string> = {
      serpapi: 'Google 搜索结果，结构化 JSON',
      bocha: '国内搜索 API，中文友好',
      duckduckgo: '免费无 key，限频严，适合开发调试'
    }

    return () => (
      <section class="pan-crawl-panel pan-crawl-search-provider-manager">
        <div class="pan-crawl-panel__heading">
          <div>
            <h3>搜索接口配置</h3>
            <p>管理网盘爬取使用的搜索接口，支持 SerpAPI 和博查API。</p>
          </div>
          <Button type="primary" onClick={handleAdd}>添加搜索接口</Button>
        </div>

        <div class="search-provider-list">
          {providers.value.map(provider => (
            <div key={provider.id} class="search-provider-item">
              <div class="search-provider-item__header">
                <div class="search-provider-item__info">
                  <span class="search-provider-item__name">{provider.name}</span>
                  <Tag color="blue">{PROVIDER_TYPE_LABEL[provider.type] || provider.type}</Tag>
                  {provider.isBuiltIn && <Tag color="purple">内置</Tag>}
                  {provider.isDefault && <Tag color="green">默认</Tag>}
                  {!provider.isEnabled && <Tag color="orange">已禁用</Tag>}
                </div>
                <div class="search-provider-item__actions">
                  <Tooltip title={provider.isEnabled ? '点击禁用' : '点击启用'}>
                    <Switch
                      checked={provider.isEnabled}
                      onChange={(checked: boolean) => handleToggle(provider.id, checked)}
                    />
                  </Tooltip>
                  {!provider.isDefault && provider.isEnabled && (
                    <Button size="small" onClick={() => handleSetDefault(provider.id)}>设为默认</Button>
                  )}
                  <Button size="small" onClick={() => handleTest(provider.id)} loading={testingId.value === provider.id}>
                    测试
                  </Button>
                  <Button size="small" onClick={() => handleEdit(provider)}>编辑</Button>
                  {!provider.isBuiltIn && (
                    <Button size="small" danger onClick={() => handleDelete(provider)}>删除</Button>
                  )}
                  {provider.isBuiltIn && (
                    <Tooltip title="内置 provider 不可删除（可编辑配置或禁用）">
                      <Button size="small" disabled>删除</Button>
                    </Tooltip>
                  )}
                </div>
              </div>
              <div class="search-provider-item__config">
                {provider.type === 'serpapi' && (
                  <>
                    <span>引擎: {provider.config.engine || 'google'}</span>
                    <span>语言: {provider.config.language || 'zh-cn'}</span>
                    <span>国家: {provider.config.country || 'cn'}</span>
                  </>
                )}
                {provider.type === 'bocha' && (
                  <>
                    <span>搜索类型: {provider.config.searchType === 'ai' ? 'AI搜索' : 'Web搜索'}</span>
                    <span>时间范围: {provider.config.freshness || 'noLimit'}</span>
                    <span>返回数量: {provider.config.count || 10}</span>
                  </>
                )}
                {provider.type === 'duckduckgo' && (
                  <>
                    <span>地区: {provider.config.region || 'cn'}</span>
                    <span>最大结果数: {provider.config.maxResults || 10}</span>
                    <span>超时: {provider.config.timeoutMs || 15000}ms</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {showForm.value && (
          <SearchProviderForm
            provider={editingProvider.value}
            onSubmit={handleFormSubmit}
            onCancel={handleFormCancel}
          />
        )}
      </section>
    )
  }
})