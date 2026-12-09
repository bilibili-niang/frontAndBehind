import { defineComponent, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ResourceCard } from '@pkg/core'
import { listShares, type ShareItem } from '@/api/share'
import { platformIconFor } from '@/constants/platformIcons'
import './HotResourcesSection.scss'

const HOT_SIZE = 8

/**
 * 落地页随机资源区：调公开列表接口 sort=random 每次访问随机取 N 条，复用 @pkg/ui ResourceCard
 * 三态：骨架屏（加载）/ 网格（有数据）/ 空态文案（接口空或失败）
 */
export default defineComponent({
  name: 'HotResourcesSection',
  setup() {
    const { t } = useI18n()
    const router = useRouter()
    const list = ref<ShareItem[]>([])
    const loading = ref(true)

    onMounted(async () => {
      const res = await listShares({ current: 1, size: HOT_SIZE, sort: 'random' })
      if (res?.isSuccess()) {
        list.value = res.getData()?.records ?? []
      }
      loading.value = false
    })

    return () => (
      <section class="hot-resources-section" id="resources">
        <div class="hot-resources-section__inner">
          <div class="hot-resources-section__header" data-animate="fade-up">
            <h2 class="hot-resources-section__title">{t('sharePublic.landing.hotTitle')}</h2>
            <p class="hot-resources-section__desc">{t('sharePublic.landing.hotDesc')}</p>
          </div>

          {loading.value ? (
            <div class="hot-resources-section__grid" aria-busy="true">
              {Array.from({ length: HOT_SIZE }, (_, i) => (
                <div key={i} class="hot-resources-section__skeleton" />
              ))}
            </div>
          ) : list.value.length > 0 ? (
            <div class="hot-resources-section__grid">
              {/* 卡片直接作为 grid item（与 share-home 同构）：包一层 div 会停下
                  blockification，a.card-wrap 保持 inline 导致 aspect-ratio 失效、卡片塌高 */}
              {list.value.map((item) => (
                <ResourceCard
                  key={item.id}
                  item={item}
                  to={`/share/detail/${item.id}`}
                  platformIcon={platformIconFor(item.platform)}
                />
              ))}
            </div>
          ) : (
            <p class="hot-resources-section__empty">{t('sharePublic.landing.hotEmpty')}</p>
          )}

          {list.value.length > 0 && (
            <div class="hot-resources-section__more">
              <button
                class="hot-resources-section__more-btn"
                onClick={() => router.push('/share/home')}
              >
                {t('sharePublic.landing.viewAll')}
              </button>
            </div>
          )}
        </div>
      </section>
    )
  }
})
