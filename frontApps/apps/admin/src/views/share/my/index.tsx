/**
 * Share My - 我的发布 + 我的收藏
 *
 * Story: 2.5-my-publish-manage
 */

import { defineComponent, onMounted, ref } from 'vue'
import { Tabs, Spin, Empty, Button, message } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import ShareCard from '@/components/share-card'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '我的分享',
  requiresAuth: false,
  permission: 'share:create',
  hideInMenu: true
}

export default defineComponent({
  name: 'ShareMy',
  setup() {
    const router = useRouter()
    const store = useShareStore()
    const activeTab = ref('publish')

    onMounted(async () => {
      await Promise.all([store.fetchMyPublish(), store.fetchMyFavorite()])
    })

    const handleRestore = async (id: string) => {
      await store.submitRestore(id)
      await store.fetchMyPublish()
    }

    const handleRemove = async (id: string) => {
      await store.submitRemove(id)
      await store.fetchMyPublish()
    }

    return () => (
      <div class="share-my">
        <Tabs
          v-model={[activeTab.value, 'activeKey']}
          items={[
            { key: 'publish', label: `我的发布 (${store.myPublishList.length})` },
            { key: 'favorite', label: `我的收藏 (${store.myFavoriteList.length})` }
          ]}
        />

        {activeTab.value === 'publish' && (
          <div class="share-my__list">
            {store.myPublishList.length === 0
              ? <Empty description="暂无发布" />
              : store.myPublishList.map(item => (
                  <div key={item.id} class="share-my__item">
                    <ShareCard
                      item={item}
                      onClick={(id: string) => router.push(`/share/detail/${id}`)}
                    />
                    <div class="share-my__actions">
                      {item.status === 1
                        ? <Button size="small" onClick={() => handleRestore(item.id)}>重新上架</Button>
                        : <Button size="small" danger onClick={() => handleRemove(item.id)}>下架</Button>}
                    </div>
                  </div>
                ))}
          </div>
        )}

        {activeTab.value === 'favorite' && (
          <div class="share-my__list">
            {store.myFavoriteList.length === 0
              ? <Empty description="暂无收藏" />
              : store.myFavoriteList.map((fav: any) => (
                  <div key={fav.id} class="share-my__item">
                    {/* fav 通过 shareId 跳转详情 */}
                    <Button onClick={() => router.push(`/share/detail/${fav.shareId}`)}>
                      查看收藏
                    </Button>
                  </div>
                ))}
          </div>
        )}
      </div>
    )
  }
})