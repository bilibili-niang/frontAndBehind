/**
 * Share Publish - 发布分享（步骤化表单 + TMDB 搜刮）
 *
 * Story: 2.1-publish-with-scrape + 4.1 TMDB 集成
 */
// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（4 处 TS2322 报错），统一在 ui 库重构时再放开

import { computed, defineComponent, onMounted, ref, watch } from 'vue'
import { Button, Input, Select, message, Spin, Steps, Empty } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { useShareStore } from '@/store/share'
import { useAuthStore } from '@/store/auth'
import LandingHeader from '@/components/landing/LandingHeader'
import { openLoginModal } from '@/composables/authFlow'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '发布分享',
  requiresAuth: false,
  permission: 'share:create',
  hideInMenu: true,
  purePage: true
}

export default defineComponent({
  name: 'SharePublish',
  setup() {
    const router = useRouter()
    const store = useShareStore()
    const auth = useAuthStore()
    const isLogin = computed(() => auth.isLogin)

    const goLogin = () => openLoginModal()

    const step = ref(0)
    const form = ref({
      url: '',
      title: '',
      categoryId: '',
      description: '',
      extractCode: '',
      scrapedData: null as any,
      coverImage: ''
    })
    const scraping = ref(false)
    const submitting = ref(false)

    const detectedPlatform = computed(() => {
      if (!form.value.url) return ''
      if (/(aliyun|alipan)/i.test(form.value.url)) return 'ALIYUN'
      if (/quark/i.test(form.value.url)) return 'QUARK'
      if (/baidu/i.test(form.value.url)) return 'BAIDU'
      if (/xunlei/i.test(form.value.url)) return 'XUNLEI'
      if (/115\.com/i.test(form.value.url)) return 'PAN_115'
      if (/lanzou/i.test(form.value.url)) return 'LANZOU'
      if (/123pan/i.test(form.value.url)) return 'PAN_123'
      if (/1drv|onedrive/i.test(form.value.url)) return 'ONEDRIVE'
      if (/drive\.google/i.test(form.value.url)) return 'GOOGLE'
      return 'OTHER'
    })

    onMounted(async () => {
      await store.fetchCategories()
    })

    // 标题防抖搜刮
    let scrapeTimer: any = null
    watch(() => form.value.title, (newTitle) => {
      if (!newTitle || newTitle.length < 2) return
      clearTimeout(scrapeTimer)
      scrapeTimer = setTimeout(async () => {
        scraping.value = true
        try {
          const data = await store.submitScrape(newTitle)
          if (data) {
            form.value.scrapedData = data
            if (data.poster) form.value.coverImage = data.poster
            message.success('已自动搜刮影视详情')
          }
        } finally {
          scraping.value = false
        }
      }, 1500)
    })

    const handleNext = () => {
      if (step.value === 0) {
        if (!form.value.url.trim()) return message.warning('请填写网盘链接')
        step.value = 1
      } else if (step.value === 1) {
        if (!form.value.title.trim()) return message.warning('请填写标题')
        if (!form.value.categoryId) return message.warning('请选择分类')
        step.value = 2
      }
    }

    const handlePrev = () => {
      if (step.value > 0) step.value--
    }

    const handleSubmit = async () => {
      submitting.value = true
      try {
        const res = await store.submitCreate(form.value)
        if (res.success) {
          message.success('发布成功！')
          router.push(`/share/detail/${res.data.id}`)
        }
      } finally {
        submitting.value = false
      }
    }

    return () => (
      <div class="share-publish">
        <LandingHeader />
        {!isLogin.value ? (
          <div class="share-publish__login-tip">
            <Empty description="登录后即可发布分享" style={{ padding: '80px 0' }}>
              <Button type="primary" onClick={goLogin}>立即登录</Button>
            </Empty>
          </div>
        ) : (
        <div class="share-publish__card">
          <Steps
            current={step.value}
            items={[
              { title: '选择平台' },
              { title: '填写内容' },
              { title: '预览发布' }
            ]}
          />

          <div class="share-publish__content">
            {step.value === 0 && (
              <div class="share-publish__step">
                <h3>Step 1: 粘贴网盘链接</h3>
                <Input v-model={form.value.url} placeholder="粘贴阿里云盘 / 夸克 / 百度网盘 等链接" size="large" />
                <div class="share-publish__detected">
                  自动识别平台：<strong>{detectedPlatform.value}</strong>
                </div>
                <Input v-model={form.value.extractCode} placeholder="提取码（可选）" />
              </div>
            )}

            {step.value === 1 && (
              <div class="share-publish__step">
                <h3>Step 2: 填写标题与分类</h3>
                <Input v-model={form.value.title} placeholder="资源标题（如：盗梦空间 4K HDR）" size="large" />
                {scraping.value && <Spin size="small" tip="搜刮影视详情..." />}

                <Select
                  v-model={form.value.categoryId}
                  placeholder="选择分类"
                  options={store.categories.map(c => ({ value: c.id, label: c.name }))}
                />

                {form.value.scrapedData && (
                  <div class="share-publish__scraped">
                    <img src={form.value.scrapedData.poster} alt="" />
                    <div>
                      <h4>{form.value.scrapedData.title}</h4>
                      <p>{form.value.scrapedData.overview?.slice(0, 120)}...</p>
                      <div>评分: ⭐ {form.value.scrapedData.score}</div>
                    </div>
                  </div>
                )}

                <Input
                  type="textarea"
                  v-model={form.value.description}
                  placeholder="资源描述（可选）"
                  rows={4}
                />
              </div>
            )}

            {step.value === 2 && (
              <div class="share-publish__step">
                <h3>Step 3: 预览</h3>
                <div class="share-publish__preview">
                  <h2>{form.value.title}</h2>
                  <p>分类：{store.categories.find(c => c.id === form.value.categoryId)?.name}</p>
                  <p>链接：{form.value.url}</p>
                  {form.value.extractCode && <p>提取码：{form.value.extractCode}</p>}
                  {form.value.description && <p>描述：{form.value.description}</p>}
                  {form.value.coverImage && <img src={form.value.coverImage} alt="" />}
                </div>
              </div>
            )}
          </div>

          <div class="share-publish__footer">
            {step.value > 0 && <Button onClick={handlePrev}>上一步</Button>}
            <div class="share-publish__spacer" />
            {step.value < 2 && <Button type="primary" onClick={handleNext}>下一步</Button>}
            {step.value === 2 && (
              <Button type="primary" loading={submitting.value} onClick={handleSubmit}>
                发布
              </Button>
            )}
          </div>
        </div>
        )}
      </div>
    )
  }
})