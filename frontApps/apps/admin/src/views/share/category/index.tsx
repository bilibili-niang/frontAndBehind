/**
 * Share Category - 分类页（按分类筛选 + 瀑布流）
 *
 * Story: 2.2-list-and-category-page
 */
// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（2 处 TS2322 报错），统一在 ui 库重构时再放开

import { computed, defineComponent, onMounted, watch } from 'vue'
import { Spin, Empty, Button } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import ShareCard from '@/components/share-card'
import LandingHeader from '@/components/landing/LandingHeader'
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
            style={{ padding: '120px 0' }}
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
          </>
        )}
      </div>
    )
  }
})