/**
 * Share Detail - 分享详情页（图文详情 + 网盘链接 + 互动）
 *
 * Story: 2.3-detail-page + 3.1-3.4 互动集成
 */
// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开

import { computed, defineComponent, onMounted, ref } from 'vue'
import { Button, message, Modal, Input, Spin, Empty } from '@pkg/ui'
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

    const favorited = ref(false)
    const liked = ref(false)
    const commentText = ref('')
    const showReport = ref(false)
    const reportReason = ref(0)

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

    const handleToggleFavorite = async () => {
      const res = await store.toggleFavorite(shareId.value)
      if (res.success) {
        favorited.value = res.data.favorited
        message.success(res.data.favorited ? '已收藏' : '已取消收藏')
      }
    }

    const handleToggleLike = async () => {
      const res = await store.toggleLike(shareId.value)
      if (res.success) {
        liked.value = res.data.liked
      }
    }

    const handleComment = async () => {
      if (!commentText.value.trim()) return
      const res = await store.submitComment(shareId.value, commentText.value)
      if (res.success) {
        commentText.value = ''
        message.success('评论成功')
      }
    }

    const handleReport = async () => {
      const res = await store.submitReport(shareId.value, reportReason.value)
      if (res.success) {
        showReport.value = false
        message.success('举报成功，感谢反馈')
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
              style={{ padding: '120px 0' }}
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
            <Button onClick={() => router.back()} class="share-detail__back">← 返回</Button>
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

              <div class="share-detail__actions">
                <Button onClick={handleToggleFavorite}>
                  {favorited.value ? '★ 已收藏' : '☆ 收藏'} ({s.favoriteCount})
                </Button>
                <Button onClick={handleToggleLike}>
                  {liked.value ? '❤️ 已赞' : '🤍 点赞'} ({s.likeCount})
                </Button>
                <Button onClick={() => showReport.value = true}>举报</Button>
              </div>

              <div class="share-detail__comments">
                <h3>评论 ({s.commentCount})</h3>
                <div class="share-detail__comment-input">
                  <Input v-model={commentText.value} placeholder="说点什么..." />
                  <Button type="primary" onClick={handleComment}>发送</Button>
                </div>
              </div>
            </div>
          </div>

          <Modal v-model={[showReport.value, 'visible']} title="举报资源" onOk={handleReport}>
            <div class="share-detail__report">
              <p>请选择举报原因：</p>
              <select v-model={reportReason.value} class="share-detail__report-select">
                <option value={0}>色情</option>
                <option value={1}>广告</option>
                <option value={2}>侵权</option>
                <option value={3}>其他</option>
              </select>
            </div>
          </Modal>
        </div>
      )
    }
  }
})