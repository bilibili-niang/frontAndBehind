import { defineComponent, ref, onMounted } from 'vue'
import { Button, message, Switch, Tag, Tooltip } from '@pkg/ui'
import { commonDelete } from '@pkg/utils'
import { useModal } from '@pkg/core'
import { usePanCrawlStore } from '@/store/pan-crawl'
import '../styles.scss'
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

    const handleAdd = () => openFormModal(null)

    const handleEdit = (provider: SearchProviderConfig) => openFormModal(provider)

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

    const submitForm = async (data: AddSearchProviderParams, editing: SearchProviderConfig | null) => {
      if (editing) {
        // 内置 provider 不允许改 type，但后端已校验，这里再过滤一次
        const submitData: any = { ...data }
        if (editing.isBuiltIn) {
          delete submitData.type
        }
        await updateSearchProvider(editing.id, submitData)
      } else {
        await addSearchProvider(data)
      }
      await fetchProviders()
    }

    // 表单弹窗统一走 useModal 命令式体系（ESC/遮罩关闭/焦点管理由 Modal 提供，§17.10）
    const openFormModal = (provider: SearchProviderConfig | null) => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: provider ? '编辑搜索接口' : '添加搜索接口',
        width: 520,
        content: () => (
          <SearchProviderForm
            provider={provider}
            onSubmit={async (data) => {
              await submitForm(data, provider)
              modal?.close?.()
            }}
            onCancel={() => modal?.close?.()}
          />
        )
      })
    }

    const PROVIDER_TYPE_LABEL: Record<string, string> = {
      serpapi: 'SerpAPI',
      bocha: '博查API',
      duckduckgo: 'DuckDuckGo',
      tgChannel: 'TG 网盘频道'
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
      </section>
    )
  }
})