/**
 * 博客详情页（C 端公开，2026-10-13 博客功能）
 * 动态路由 /blog/detail/:id（apps/admin/src/router/index.ts 手动注册，仿 share/detail）
 * 正文经 @pkg/markdown（marked + DOMPurify）渲染；document.title 动态设为文章标题（SEO）
 */
import { computed, defineComponent, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { Button, Empty, Icon, Spin } from '@pkg/ui'
import { MarkdownRender } from '@pkg/markdown'
import type { MarkdownConfig } from '@pkg/markdown'
import LandingHeader from '@/components/landing/LandingHeader'
import { useAuthStore } from '@/store/auth'
import { getBlogArticleDetail } from '@/api/blog'
import type { BlogArticleDetailData } from '@/api/blog'
import './index.scss'

export const routeMeta = {
  title: '文章详情',
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 排版配置：颜色一律引用 --ice 变量（明暗主题自动跟随），数值为 px */
const detailMarkdownConfig: MarkdownConfig = {
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
  paragraphGap: 14,
  heading: {
    h1: { fontSize: 26, fontWeight: 700, color: 'var(--color-text-base)', marginTop: 28, marginBottom: 14 },
    h2: { fontSize: 22, fontWeight: 650, color: 'var(--color-text-base)', marginTop: 26, marginBottom: 12 },
    h3: { fontSize: 18, fontWeight: 600, color: 'var(--color-text-base)', marginTop: 22, marginBottom: 10 },
    h4: { fontSize: 16, fontWeight: 600, color: 'var(--color-text-base)', marginTop: 18, marginBottom: 8 }
  },
  list: {
    indent: 22,
    itemGap: 6,
    bulletColor: 'var(--board-blog-accent)'
  },
  code: {
    background: 'var(--ice-color-bg-200)',
    borderRadius: 6,
    padding: 12,
    fontSize: 13
  },
  blockquote: {
    borderColor: 'var(--board-blog-accent)',
    borderWidth: 3,
    background: 'var(--ice-color-bg-200)',
    padding: 12
  },
  link: {
    color: 'var(--board-blog-accent)',
    underline: true
  },
  hr: {
    color: 'var(--color-border-split)',
    height: 1,
    marginY: 24
  }
}

export default defineComponent({
  name: 'BlogDetail',
  setup() {
    const route = useRoute()
    const router = useRouter()
    const articleId = computed(() => route.params.id as string)
    const loading = ref(true)
    const notFound = ref(false)
    const article = ref<BlogArticleDetailData>()

    // 编辑入口：仅作者本人可见（归属校验后端强制，这里只做显隐）
    const authStore = useAuthStore()
    const isAuthor = computed(
      () => !!article.value?.authorId && article.value.authorId === authStore.userInfo?.id
    )
    const goEdit = () => router.push(`/blog/edit?id=${article.value!.id}`)

    const fetchDetail = async () => {
      loading.value = true
      notFound.value = false
      const res = await getBlogArticleDetail(articleId.value)
      loading.value = false
      if (!res?.isSuccess()) {
        notFound.value = true
        return
      }
      article.value = res.getData()
      document.title = `${article.value.title} - 攒点工具`
    }

    onMounted(fetchDetail)

    const goList = () => {
      router.push('/blog')
    }

    return () => (
      <div class="blog-page blog-detail-page">
        <LandingHeader />
        <main class="blog-page__main">
          {loading.value ? (
            <div class="blog-page__state">
              <Spin />
            </div>
          ) : !article.value || notFound.value ? (
            <div class="blog-page__state">
              <Empty description="文章不存在或未发布" />
              <Button type="primary" onClick={goList}>
                返回文章列表
              </Button>
            </div>
          ) : (
            <article class="blog-detail">
              <Button class="blog-detail__back" onClick={() => router.back()}>
                <Icon name="back" />
                返回文章列表
              </Button>
              <h1 class="blog-detail__title">{article.value.title}</h1>
              <div class="blog-detail__meta">
                <span class="blog-detail__meta-author">{article.value.authorName}</span>
                <span class="blog-detail__meta-dot">·</span>
                <span>{dayjs(article.value.publishedAt).format('YYYY-MM-DD HH:mm')}</span>
                <span class="blog-detail__meta-dot">·</span>
                <span>{article.value.readCount} 次阅读</span>
                {isAuthor.value && (
                  <Button type="link" size="small" class="blog-detail__edit" onClick={goEdit}>
                    编辑
                  </Button>
                )}
              </div>
              {article.value.coverUrl ? (
                <img class="blog-detail__cover" src={article.value.coverUrl} alt={article.value.title} />
              ) : null}
              <MarkdownRender
                class="blog-detail__content"
                content={article.value.content}
                config={detailMarkdownConfig}
              />
            </article>
          )}
        </main>
      </div>
    )
  }
})
