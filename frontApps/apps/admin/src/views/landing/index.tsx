import { defineComponent, onMounted } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import { useSeoMeta } from '@/composables/useSeoMeta'
import './index.scss'
import '@/styles/scroll-animations.scss'
import LandingHeader from '@/components/landing/LandingHeader'
import HeroSection from '@/components/landing/HeroSection'
import FeaturesSection from '@/components/landing/FeaturesSection'
import StatisticsSection from '@/components/landing/StatisticsSection'
import TemplatesSection from '@/components/landing/TemplatesSection'
import AdvantagesSection from '@/components/landing/AdvantagesSection'
import BottomRevealSection from '@/components/landing/BottomRevealSection'
import FooterSection from '@/components/landing/FooterSection'

export default defineComponent({
  name: 'Landing',
  setup() {
    useSeoMeta({
      title: 'Fight4Beauty - AI智能简历制作平台 | 免费简历模板与在线编辑器',
      description:
        'Fight4Beauty 提供海量精美简历模板，AI 智能优化简历内容，3分钟生成专业简历。支持多端同步、PDF高清导出，助你轻松求职。',
      keywords: ['简历', '在线简历制作', 'AI简历', '简历模板', '简历编辑器', 'PDF导出', 'Fight4Beauty', '求职'],
      url: 'https://fight4beauty.com/landing',
      type: 'website',
      siteName: 'Fight4Beauty',
      locale: 'zh_CN'
    })

    onMounted(() => {
      // 普通元素的观察器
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

      // Footer 专用观察器 - 更严格的触发条件
      const footerObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('animate-in')
              footerObserver.unobserve(entry.target)
            }
          })
        },
        {
          threshold: 0.5, // 需要 50% 进入视口
          rootMargin: '0px 0px -50px 0px'
        }
      )

      // 底部信息区观察器 - 必须在用户"真正滚到接近底部"时才触发
      // 用更激进的 rootMargin：元素需要在视口下方 200px 内才视为可见
      const bottomRevealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              // 整段先入场
              entry.target.classList.add('animate-in')
              // 内部条目随后交错入场
              const items = entry.target.querySelectorAll('[data-animate="reveal-up-item"]')
              items.forEach((item) => bottomRevealObserver.observe(item))
              bottomRevealObserver.unobserve(entry.target)
            }
          })
        },
        {
          threshold: 0.05,
          rootMargin: '0px 0px -200px 0px'
        }
      )

      // 分别观察
      document.querySelectorAll('[data-animate]:not(.footer-section):not([data-animate="reveal-up"]):not([data-animate="reveal-up-item"])').forEach((el) => {
        observer.observe(el)
      })

      const footer = document.querySelector('.footer-section')
      if (footer) {
        footerObserver.observe(footer)
      }

      const bottomReveal = document.querySelector('.bottom-reveal-section')
      if (bottomReveal) {
        bottomRevealObserver.observe(bottomReveal)
      }

      // 触发预渲染就绪事件（prerender 插件会等待这个事件再捕获 HTML）
      document.dispatchEvent(new Event('render-event'))
    })

    return () => (
      <div class="landing-page">
        <LandingHeader />
        <main class="landing-main">
          <HeroSection />
          <FeaturesSection />
          <StatisticsSection />
          <TemplatesSection />
          <AdvantagesSection />
          <BottomRevealSection />
          <FooterSection />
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
