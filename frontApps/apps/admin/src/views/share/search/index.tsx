/**
 * Share Search - 搜索页
 *
 * Story: 2.4-search-and-filter
 */

import { computed, defineComponent, onMounted, ref, watch } from 'vue'
import { Input, Spin, Empty, Button } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import { ResourceCard } from '@pkg/ui'
import LandingHeader from '@/components/landing/LandingHeader'
import { useSeenResources } from '@/composables/useSeenResources'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '搜索',
  hideInMenu: true,
  requiresAuth: false,
  purePage: true
}

export default defineComponent({
  name: 'ShareSearch',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const store = useShareStore()
    const keyword = ref((route.query.keyword as string) || '')
    const hasSearched = ref(!!(route.query.keyword as string))
    const { has: isSeen } = useSeenResources()

    const loadData = async () => {
      if (!keyword.value.trim()) return
      await store.fetchList({
        keyword: keyword.value.trim(),
        current: 1,
        size: 50
      })
    }

    onMounted(() => { if (hasSearched.value) loadData() })

    watch(() => route.query.keyword, (val) => {
      keyword.value = (val as string) || ''
      hasSearched.value = !!keyword.value
      if (hasSearched.value) loadData()
    })

    const handleSearch = () => {
      const kw = keyword.value.trim()
      if (!kw) return
      router.push({ path: '/share/search', query: { keyword: kw } })
    }

    return () => (
      <div class="share-search">
        <LandingHeader />
        <div class="share-search__bar">
          <Input
            v-model={keyword.value}
            placeholder="输入关键词搜索..."
            size="large"
            onPressEnter={handleSearch}
          />
        </div>

        {!hasSearched.value ? (
          <Empty description="输入关键词开始搜索" class="share-search__hint-empty" />
        ) : (
          <Spin spinning={store.loading}>
            {store.list.length === 0
              ? <Empty description={`未找到"${keyword.value}"相关资源`} />
              : <div class="share-search__grid">
                  {store.list.map(item => (
                    <ResourceCard
                      key={item.id}
                      item={item}
                      to={`/share/detail/${item.id}`}
                      seen={isSeen(item.id)}
                    />
                  ))}
                </div>}
          </Spin>
        )}
      </div>
    )
  }
})