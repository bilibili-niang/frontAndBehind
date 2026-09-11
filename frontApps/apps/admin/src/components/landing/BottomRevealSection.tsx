import { defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { registerVisible, ensureRegisterModal } from '@/composables/authFlow'
import { IconRefresh, IconPlatforms, IconDetect } from './bottom-reveal-icons'
import './BottomRevealSection.scss'

/**
 * 底部信息展示区
 * - 仅在用户滚动到接近页面底部时才从下方滑入出现
 * - 伴随透明度 + 缩放 + 位移的复合动画
 * - 整段是一个"开始行动"的 CTA，配合若干信息条目（更新 / 平台 / 检测）
 */
export default defineComponent({
  name: 'BottomRevealSection',
  setup() {
    const router = useRouter()

    // icon 为小黑主题手绘 SVG（bottom-reveal-icons.tsx，ian-xiaohei 技能 IP 规范）
    const infoItems = [
      {
        Icon: IconRefresh,
        title: '持续更新',
        desc: '爬取管线每日收录新资源'
      },
      {
        Icon: IconPlatforms,
        title: '多平台覆盖',
        desc: '阿里 / 夸克 / 百度等主流网盘一站聚合'
      },
      {
        Icon: IconDetect,
        title: '失效检测',
        desc: '链接健康实时检测，失效自动标记'
      }
    ]

    /** 浏览资源无需登录，主 CTA 直接进资源首页 */
    const goShareHome = () => router.push('/share/home')

    const openRegister = () => {
      registerVisible.value = true
      ensureRegisterModal()
    }

    return () => (
      <section
        class="bottom-reveal-section"
        data-animate="reveal-up"
        data-animate-delay="0"
      >
        <div class="bottom-reveal-section__inner">
          <div class="bottom-reveal-section__head">
            <span class="bottom-reveal-section__eyebrow">READY TO EXPLORE</span>
            <h2 class="bottom-reveal-section__title">找资源，从攒点开始</h2>
            <p class="bottom-reveal-section__subtitle">
              浏览无需注册，资源持续更新，失效链接自动检测标记。
            </p>
          </div>

          <ul class="bottom-reveal-section__list">
            {infoItems.map((item, index) => (
              <li
                class="bottom-reveal-section__item"
                key={item.title}
                data-animate="reveal-up-item"
                data-animate-delay={String((index + 1) * 120)}
              >
                <div class="bottom-reveal-section__icon">
                  <item.Icon />
                </div>
                <div class="bottom-reveal-section__item-body">
                  <h3 class="bottom-reveal-section__item-title">{item.title}</h3>
                  <p class="bottom-reveal-section__item-desc">{item.desc}</p>
                </div>
              </li>
            ))}
          </ul>

          <div class="bottom-reveal-section__actions">
            <Button
              type="primary"
              size="large"
              class="bottom-reveal-section__cta-primary"
              onClick={goShareHome}
            >
              立即浏览资源
            </Button>
            <Button
              size="large"
              variant="outlined"
              class="bottom-reveal-section__cta-secondary"
              onClick={openRegister}
            >
              创建账号
            </Button>
          </div>
        </div>
      </section>
    )
  }
})
