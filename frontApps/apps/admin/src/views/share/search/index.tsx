/**
 * Share Search - 搜索页
 *
 * Story: 2.4-search-and-filter
 */

import { computed, defineComponent, onMounted, ref, watch } from 'vue'
import { Input, Spin, Empty } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import ShareCard from '@/components/share-card'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '搜索',
  hideInMenu: true,
  requiresAuth: false
}

export default defineComponent({
  name: 'ShareSearch',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const store = useShareStore()
    const keyword = ref((route.query.keyword as string) || '')

    const loadData = async () => {
      await store.fetchList({
        keyword: keyword.value || undefined,
        current: 1,
        size: 50
      })
    }

    onMounted(loadData)

    watch(() => route.query.keyword, (val) => {
      keyword.value = (val as string) || ''
      loadData()
    })

    const handleSearch = () => {
      router.push({ path: '/share/search', query: { keyword: keyword.value } })
    }

    return () => (
      <div class="share-search">
        <div class="share-search__bar">
          <Input
            v-model={keyword.value}
            placeholder="输入关键词搜索..."
            size="large"
            onPressEnter={handleSearch}
          />
        </div>

        <Spin spinning={store.loading}>
          {store.list.length === 0
            ? <Empty description={`未找到"${keyword.value}"相关资源`} />
            : <div class="share-search__grid">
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