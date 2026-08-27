/**
 * Share My - 我的发布
 *
 * Story: 2.5-my-publish-manage
 */

import { computed, defineComponent, onMounted } from 'vue'
import { Empty, Button } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import { useAuthStore } from '@/store/auth'
import ShareCard from '@/components/share-card'
import LandingHeader from '@/components/landing/LandingHeader'
import { openLoginModal } from '@/composables/authFlow'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '我的分享',
  requiresAuth: false,
  permission: 'share:create',
  hideInMenu: true,
  purePage: true
}

export default defineComponent({
  name: 'ShareMy',
  setup() {
    const router = useRouter()
    const store = useShareStore()
    const auth = useAuthStore()
    const isLogin = computed(() => auth.isLogin)

    onMounted(async () => {
      if (!isLogin.value) return
      await store.fetchMyPublish()
    })

    const handleRestore = async (id: string) => {
      await store.submitRestore(id)
      await store.fetchMyPublish()
    }

    const handleRemove = async (id: string) => {
      await store.submitRemove(id)
      await store.fetchMyPublish()
    }

    const goLogin = () => openLoginModal()

    return () => (
      <div class="share-my">
        <LandingHeader />
        {!isLogin.value ? (
          <Empty
            description="登录后查看我的发布"
            style={{ padding: '80px 0' }}
          >
            <Button type="primary" onClick={goLogin}>立即登录</Button>
          </Empty>
        ) : (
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
      </div>
    )
  }
})