/**
 * 博客列表页（C 端公开，2026-10-13 博客功能）
 * 纸面基调对齐 share/home（板报/画报风），卡片纵向流 + 分页
 */
import { computed, defineComponent, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { Button, Empty, Pagination, Spin } from '@pkg/ui'
import LandingHeader from '@/components/landing/LandingHeader'
import { getBlogArticles } from '@/api/blog'
import type { BlogArticleSummary } from '@/api/blog'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '文章',
  requiresAuth: false,
  hideInMenu: true,
  purePage: true,
  description: '攒点工具官方博客：产品动态、使用教程与资源榜单解读。',
  keywords: ['博客', '文章', '攒点工具', 'zandian', '网盘资源']
}

export default defineComponent({
  name: 'BlogList',
  setup() {
    const router = useRouter()
    const loading = ref(false)
    const loadError = ref(false)
    const records = ref<BlogArticleSummary[]>([])
    const total = ref(0)
    const current = ref(1)
    const pageSize = ref(10)

    const hasMore = computed(() => total.value > pageSize.value)

    const fetchList = async () => {
      loading.value = true
      loadError.value = false
      const res = await getBlogArticles({ current: current.value, size: pageSize.value })
      loading.value = false
      if (!res?.isSuccess()) {
        loadError.value = true
        return
      }
      const data = res.getData()
      records.value = data.records
      total.value = data.total
    }

    onMounted(fetchList)

    const handlePageChange = (page: number, size: number) => {
      current.value = page
      pageSize.value = size
      fetchList()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const openDetail = (id: string) => {
      router.push(`/blog/detail/${id}`)
    }

    return () => (
      <div class="blog-page">
        <LandingHeader />
        <main class="blog-page__main">
          <section class="blog-hero">
            <h1 class="blog-hero__title">文章</h1>
            <p class="blog-hero__subtitle">产品动态 · 使用教程 · 榜单解读</p>
          </section>

          {loading.value ? (
            <div class="blog-page__state">
              <Spin />
            </div>
          ) : loadError.value ? (
            <div class="blog-page__state">
              <Empty description="加载失败" />
              <Button type="primary" onClick={() => fetchList()}>
                重试
              </Button>
            </div>
          ) : records.value.length === 0 ? (
            <div class="blog-page__state">
              <Empty description="暂无文章" />
            </div>
          ) : (
            <div class="blog-list">
              {records.value.map((item) => (
                <article class="blog-card" key={item.id} onClick={() => openDetail(item.id)}>
                  <div class="blog-card__cover">
                    {item.coverUrl ? (
                      <img class="blog-card__cover-img" src={item.coverUrl} alt={item.title} />
                    ) : (
                      <div class="blog-card__cover-fallback">{item.title.slice(0, 1)}</div>
                    )}
                  </div>
                  <div class="blog-card__body">
                    <h2 class="blog-card__title">{item.title}</h2>
                    <p class="blog-card__summary">{item.summary}</p>
                    <div class="blog-card__meta">
                      <span class="blog-card__meta-author">{item.authorName}</span>
                      <span class="blog-card__meta-dot">·</span>
                      <span>{dayjs(item.publishedAt).format('YYYY-MM-DD')}</span>
                      <span class="blog-card__meta-dot">·</span>
                      <span>{item.readCount} 次阅读</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {hasMore.value ? (
            <div class="blog-page__pager">
              <Pagination
                current={current.value}
                pageSize={pageSize.value}
                total={total.value}
                onChange={handlePageChange}
              />
            </div>
          ) : null}
        </main>
      </div>
    )
  }
})
