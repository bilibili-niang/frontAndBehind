/**
 * Share Home - C 端首页（搜索 + 瀑布流 + 来源类型 Tab + 平台筛选）
 *
 * 网盘搜索主页，核心交互为搜索框 + 来源类型切换 + 平台筛选
 */

import { defineComponent, onMounted, ref, computed } from 'vue'
import { Empty, Spin, Select, Input } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import ShareCard from '@/components/share-card'
import LandingHeader from '@/components/landing/LandingHeader'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '资源分享',
  icon: 'Share',
  order: 8,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const SOURCE_TABS = [
  { key: 'all', label: '全部' },
  { key: 'manual', label: '手动分享' },
  { key: 'crawl', label: '网盘资源' }
]

const PLATFORM_OPTIONS = [
  { value: '', label: '全部平台' },
  { value: 'ALIYUN', label: '阿里云盘' },
  { value: 'QUARK', label: '夸克网盘' },
  { value: 'BAIDU', label: '百度网盘' },
  { value: 'XUNLEI', label: '迅雷网盘' },
  { value: 'PAN_115', label: '115网盘' },
  { value: 'PAN_123', label: '123网盘' },
  { value: 'OTHER', label: '其他' }
]

export default defineComponent({
  name: 'ShareHome',
  setup() {
    const store = useShareStore()
    const router = useRouter()
    const keyword = ref('')
    const activeTab = ref('all')
    const selectedPlatform = ref('')

    const loadData = async () => {
      await store.fetchList({
        keyword: keyword.value || undefined,
        sourceType: activeTab.value,
        platform: selectedPlatform.value || undefined,
        current: 1,
        size: 30
      })
    }

    onMounted(async () => {
      await Promise.all([store.fetchTags(), loadData()])
    })

    const handleSearch = () => loadData()

    const handleTabChange = (tab: string) => {
      activeTab.value = tab
      loadData()
    }

    const handlePlatformChange = (platform: string) => {
      selectedPlatform.value = platform
      loadData()
    }

    const handleCardClick = (id: string) => {
      router.push(`/share/detail/${id}`)
    }

    return () => (
      <div class="share-home">
        <LandingHeader />
        <section class="share-home__hero">
          <h1>资源分享社区</h1>
          <p>发现优质网盘资源，一键复制下载</p>

          <div class="share-home__tabs">
            {SOURCE_TABS.map(tab => (
              <button
                key={tab.key}
                class={{
                  'share-home__tab': true,
                  'is-active': activeTab.value === tab.key
                }}
                onClick={() => handleTabChange(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div class="share-home__search">
            <Input
              class="share-home__search-input"
              v-model={keyword.value}
              placeholder="搜索资源标题、描述..."
              size="large"
              onPressEnter={handleSearch}
            />
            <Select
              class="share-home__platform-select"
              v-model={selectedPlatform.value}
              options={PLATFORM_OPTIONS}
              size="large"
              onChange={handlePlatformChange}
            />
            <button
              class="share-home__search-btn"
              onClick={handleSearch}
            >
              搜索
            </button>
          </div>
        </section>

        <Spin spinning={store.loading}>
          {store.list.length === 0
            ? <Empty description="暂无资源" />
            : <div class="share-home__grid">
                {store.list.map(item => (
                  <ShareCard key={item.id} item={item} onClick={handleCardClick} />
                ))}
              </div>}
        </Spin>
      </div>
    )
  }
})
