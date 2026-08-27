/**
 * Share Detail - 分享详情页（图文详情 + 网盘链接）
 *
 * Story: 2.3-detail-page
 */

import { computed, defineComponent, onMounted, ref } from 'vue'
import { Button, message, Input, Spin, Empty } from '@pkg/ui'
import { useRoute, useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import LandingHeader from '@/components/landing/LandingHeader'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '分享详情',
  hideInMenu: true,
  requiresAuth: false,
  purePage: true
}

export default defineComponent({
  name: 'ShareDetail',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const store = useShareStore()
    const shareId = computed(() => route.params.id as string)

    const loading = ref(true)
    const notFound = ref(false)
    const detail = computed(() => store.detail)

    const loadDetail = async () => {
      loading.value = true
      notFound.value = false
      try {
        await store.fetchDetail(shareId.value)
        notFound.value = !store.detail
      } catch {
        notFound.value = true
      } finally {
        loading.value = false
      }
    }

    onMounted(() => loadDetail())

    const handleCopyUrl = async () => {
      if (!detail.value) return
      try {
        await navigator.clipboard.writeText(detail.value.url)
        message.success('已复制到剪贴板')
      } catch {
        message.error('复制失败，请手动复制')
      }
    }

    return () => {
      if (loading.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            <div class="share-detail__loading"><Spin tip="加载中..." /></div>
          </div>
        )
      }
      if (notFound.value || !detail.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            <Empty
              description="分享不存在或已下架"
              class="share-detail__loading"
            >
              <Button type="primary" onClick={() => router.push('/share/home')}>
                返回资源广场
              </Button>
            </Empty>
          </div>
        )
      }
      const s = detail.value
      const scraped = s.scrapedData
      const poster = s.coverImage || scraped?.poster

      return (
        <div class="share-detail share-detail--pure">
          <LandingHeader />
          <div class="share-detail__hero">
            <Button onClick={() => router.back()} class="share-detail__back">返回资源广场</Button>
          </div>

          <div class="share-detail__main">
            <div class="share-detail__poster">
              {poster
                ? <img src={poster} alt={s.title} />
                : <div class="share-detail__poster-placeholder">暂无封面</div>}
            </div>

            <div class="share-detail__info">
              <h1>{s.title}</h1>
              {scraped && (
                <div class="share-detail__meta">
                  {scraped.score && <span class="share-detail__score">⭐ {scraped.score.toFixed(1)}</span>}
                  {scraped.year && <span>{scraped.year}</span>}
                  {scraped.runtime && <span>{scraped.runtime} 分钟</span>}
                  {scraped.genres?.length && <span>{scraped.genres.join(' / ')}</span>}
                </div>
              )}

              {scraped?.overview && <p class="share-detail__overview">{scraped.overview}</p>}

              {scraped?.cast?.length && (
                <div class="share-detail__cast">
                  <strong>演员：</strong>
                  {scraped.cast.join(' / ')}
                </div>
              )}

              <div class="share-detail__panel">
                <div class="share-detail__url-row">
                  <Input value={s.url} readonly />
                  <Button type="primary" onClick={handleCopyUrl}>复制链接</Button>
                </div>
                {s.extractCode && (
                  <div class="share-detail__extract">
                    <strong>提取码：</strong>
                    <code>{s.extractCode}</code>
                    <Button size="small" onClick={async () => {
                      await navigator.clipboard.writeText(s.extractCode || '')
                      message.success('已复制提取码')
                    }}>复制</Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )
    }
  }
})
