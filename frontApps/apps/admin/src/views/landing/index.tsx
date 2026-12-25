import { defineComponent, onMounted, ref, Transition } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteMeta } from '@/router/routeMeta'
import { useSeoMeta } from '@/composables/useSeoMeta'
import './index.scss'
import '@/styles/scroll-animations.scss'
import LandingHeader from '@/components/landing/LandingHeader'
import HeroSection from '@/components/landing/HeroSection'
import HotResourcesSection from '@/components/landing/HotResourcesSection'
import BottomRevealSection from '@/components/landing/BottomRevealSection'
import FeatureSwitchSection, { type LandingFeatureKey } from '@/components/landing/FeatureSwitchSection'
import ResumeShowcaseSection from '@/components/landing/ResumeShowcaseSection'
import FooterSection from '@/components/landing/FooterSection'

export default defineComponent({
  name: 'Landing',
  setup() {
    const { t } = useI18n()
    // ---- 功能切换状态：默认网盘资源分享，选中态不持久化 ----
    const activeFeature = ref<LandingFeatureKey>('share')

    // SEO head 随语言切换重算：必须传 getter（函数），让 t() 在 watchEffect 内每次重新求值；
    // 传对象字面量会让 t() 在 setup 时固化成中文字符串，切语言时 i18n.global.locale 变化
    // 虽触发 watchEffect 重跑，但 title/description 仍是旧文案（页签标题不随语言变）。
    useSeoMeta(() => ({
      title: t('seo.landingTitle'),
      description: t('seo.landingDescription'),
      keywords: t('seo.landingKeywords').split(','),
      url: '/landing',
      type: 'website',
      siteName: t('seo.siteName')
    }))

    // ---- 交互：单屏无滚动，切换只更新功能态，焦点留在被点击的卡片上 ----
    const handleFeatureSelect = (key: LandingFeatureKey) => {
      activeFeature.value = key
    }

    // ---- 入场动画：切换态主展示区由 <Transition> 独立控制 ----
    // Landing 的 IntersectionObserver 只在 onMounted 跑一次；切回 share 时 HeroSection /
    // HotResourcesSection 会重新挂载，其 [data-animate] 初始 opacity:0 且不会再被观察，
    // 因此在 Transition 进入时主动补齐 animate-in，避免整块主展示区空白
    const activateStageAnimations = (el: Element) => {
      el.querySelectorAll('[data-animate]').forEach((node) => node.classList.add('animate-in'))
    }

    onMounted(() => {
      // 普通元素的观察器（仅观察主展示区：底部常驻条在单屏内不使用 data-animate）
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('animate-in')
              observer.unobserve(entry.target)
            }
          })
        },
        {
          threshold: 0.2,
          rootMargin: '0px 0px -100px 0px'
        }
      )

      document.querySelectorAll('[data-animate]:not(.footer-section):not([data-animate="reveal-up"]):not([data-animate="reveal-up-item"])').forEach((el) => {
        observer.observe(el)
      })

      // 触发预渲染就绪事件（prerender 插件会等待这个事件再捕获 HTML）
      document.dispatchEvent(new Event('render-event'))
    })

    return () => (
      <div class="landing-page" data-feature={activeFeature.value}>
        <LandingHeader />
        <main class="landing-main">
          <div
            class="landing-feature-stage"
            id="landing-feature-stage"
            role="tabpanel"
            aria-labelledby={`feature-tab-${activeFeature.value}`}
          >
            <Transition name="landing-feature" mode="out-in" onEnter={activateStageAnimations}>
              <div key={activeFeature.value} class="landing-feature-stage__pane">
                {activeFeature.value === 'share' ? (
                  <div class="share-stage">
                    <HeroSection />
                    <HotResourcesSection />
                  </div>
                ) : (
                  <ResumeShowcaseSection />
                )}
              </div>
            </Transition>
          </div>

          {/* 底部常驻区：相对定位排在单屏底部，不使用 fixed/sticky，也不产生滚动 */}
          <div class="landing-deck">
            <BottomRevealSection compact />
            <FeatureSwitchSection active={activeFeature.value} onSelect={handleFeatureSelect} />
            <FooterSection compact />
          </div>
        </main>
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: '首页',
  order: 0,
  hideInMenu: true,
  purePage: true
}
