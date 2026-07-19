/**
 * Share Category - 分类页（按分类筛选 + 瀑布流）
 *
 * Story: 2.2-list-and-category-page
 */

import { computed, defineComponent, onMounted, watch } from 'vue'
import { Spin, Empty } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import ShareCard from '@/components/share-card'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '分类',
  hideInMenu: true,
  requiresAuth: false
}

export default defineComponent({
  name: 'ShareCategory',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const store = useShareStore()
    const slug = computed(() => route.params.slug as string)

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

    onMounted(async () => {
      await store.fetchCategories()
      await loadData()
    })

    watch(() => slug.value, loadData)

    return () => (
      <div class="share-category">
        <header class="share-category__header">
          <h1>{currentCategory.value?.icon} {currentCategory.value?.name || '未知分类'}</h1>
          <p>{currentCategory.value?.description || ''}</p>
        </header>

        <Spin spinning={store.loading}>
          {store.list.length === 0
            ? <Empty description="该分类暂无资源" />
            : <div class="share-category__grid">
                {store.list.map(item => (
                  <ShareCard
                    key={item.id}
                    item={item}
                    onClick={(id: string) => router.push(`/share/detail/${id}`)}
                  />
                ))}
              </div>}
        </Spin>
      </div>
    )
  }
})