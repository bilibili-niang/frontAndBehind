/**
 * Share Home - C 端首页（瀑布流 + 分类导航 + 搜索）
 *
 * Story: 2.2-list-and-category-page
 */

import { computed, defineComponent, onMounted, ref } from 'vue'
import { Empty, Spin } from '@pkg/ui'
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

export default defineComponent({
  name: 'ShareHome',
  setup() {
    const store = useShareStore()
    const router = useRouter()
    const keyword = ref('')
    const activeCategory = ref<string | undefined>()

    const loadData = async () => {
      await store.fetchList({
        keyword: keyword.value || undefined,
        categoryId: activeCategory.value,
        current: 1,
        size: 30
      })
    }

    onMounted(async () => {
      await Promise.all([store.fetchCategories(), store.fetchTags(), loadData()])
    })

    const handleSearch = () => loadData()
    const handleCategoryClick = (id?: string) => {
      activeCategory.value = activeCategory.value === id ? undefined : id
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
          <div class="share-home__search">
            <input
              class="share-home__search-input"
              v-model={keyword.value}
              placeholder="搜索资源标题、描述..."
              onKeydown={(e: KeyboardEvent) => e.key === 'Enter' && handleSearch()}
            />
            <button
              class="share-home__search-btn"
              onClick={handleSearch}
            >
              搜索
            </button>
          </div>
          <nav class="share-home__categories">
            <span
              class={['share-home__cat', !activeCategory.value && 'is-active']}
              onClick={() => handleCategoryClick(undefined)}
            >
              全部
            </span>
            {store.categories.map(c => (
              <span
                key={c.id}
                class={['share-home__cat', activeCategory.value === c.id && 'is-active']}
                onClick={() => handleCategoryClick(c.id)}
              >
                {c.icon} {c.name}
              </span>
            ))}
          </nav>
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