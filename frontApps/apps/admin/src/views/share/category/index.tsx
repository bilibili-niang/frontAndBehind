/**
 * Share Category - 分类页（按分类筛选 + 瀑布流）
 *
 * Story: 2.2-list-and-category-page
 */

import { computed, defineComponent, onMounted, ref, watch } from 'vue'
import { Spin, Empty, Button } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import { ResourceCard } from '@pkg/ui'
import LandingHeader from '@/components/landing/LandingHeader'
import ShareLoadMore from '../components/LoadMore'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '分类',
  hideInMenu: true,
  requiresAuth: false,
  purePage: true
}

export default defineComponent({
  name: 'ShareCategory',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const store = useShareStore()
    const slug = computed(() => route.params.slug as string)
    const categoriesReady = ref(false)
    const notFound = ref(false)

    const currentCategory = computed(() =>
      store.categories.find(c => c.slug === slug.value)
    )

    const loadData = async () => {
      if (!currentCategory.value) return
      await store.fetchList({
        categoryId: currentCategory.value.id,
        current: 1,
        size: 30
      })
    }

    // 0922 T3.2：加载更多（追加模式，筛选条件保持不变）
    const hasMore = computed(() => store.list.length < store.total)
    const handleLoadMore = async () => {
      if (!currentCategory.value) return
      await store.appendList({ categoryId: currentCategory.value.id })
    }

    onMounted(async () => {
      await store.fetchCategories()
      categoriesReady.value = true
      // slug 不匹配 → 标记 notFound
      notFound.value = !currentCategory.value
      if (!notFound.value) await loadData()
    })

    watch(() => slug.value, () => {
      notFound.value = categoriesReady.value && !currentCategory.value
      if (currentCategory.value) loadData()
    })

    return () => (
      <div class="share-category">
        <LandingHeader />
        {categoriesReady.value && notFound.value ? (
          <Empty
            description="分类不存在"
            class="share-category__not-found"
          >
            <Button type="primary" onClick={() => router.push('/share/home')}>
              返回资源广场
            </Button>
          </Empty>
        ) : (
          <>
            <header class="share-category__header">
              <h1>{currentCategory.value?.icon} {currentCategory.value?.name || '未知分类'}</h1>
              <p>{currentCategory.value?.description || ''}</p>
            </header>

            <Spin spinning={store.loading}>
              {store.list.length === 0
                ? <Empty description="该分类暂无资源" />
                : <>
                    <div class="share-category__count">共 {store.total} 条资源</div>
                    <div class="share-category__grid">
                      {store.list.map(item => (
                        <ResourceCard
                          key={item.id}
                          item={item}
                          to={`/share/detail/${item.id}`}
                        />
                      ))}
                    </div>
                    <ShareLoadMore
                      loading={store.loading}
                      hasMore={hasMore.value}
                      onMore={handleLoadMore}
                    />
                  </>}
            </Spin>
          </>
        )}
      </div>
    )
  }
})