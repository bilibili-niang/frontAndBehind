import { defineComponent, onMounted } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'
import '@/styles/scroll-animations.scss'
import LandingHeader from '@/components/landing/LandingHeader'
import HeroSection from '@/components/landing/HeroSection'
import FeaturesSection from '@/components/landing/FeaturesSection'
import StatisticsSection from '@/components/landing/StatisticsSection'
import TemplatesSection from '@/components/landing/TemplatesSection'
import AdvantagesSection from '@/components/landing/AdvantagesSection'
import FooterSection from '@/components/landing/FooterSection'

export default defineComponent({
  name: 'Landing',
  setup() {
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

      // 分别观察
      document.querySelectorAll('[data-animate]:not(.footer-section)').forEach((el) => {
        observer.observe(el)
      })

      const footer = document.querySelector('.footer-section')
      if (footer) {
        footerObserver.observe(footer)
      }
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
        </main>
        <FooterSection />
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
