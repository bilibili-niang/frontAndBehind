import { defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useLoginGuard } from '@pkg/core'
import { jumpCreateResume, jumpWelcome } from '@/router/jump'
import './BottomRevealSection.scss'

/**
 * 底部信息展示区
 * - 仅在用户滚动到接近页面底部时才从下方滑入出现
 * - 伴随透明度 + 缩放 + 位移的复合动画
 * - 整段是一个"开始行动"的 CTA，配合若干信息条目（更新 / 用户 / 数据）
 */
export default defineComponent({
  name: 'BottomRevealSection',
  setup() {
    const { requireLogin } = useLoginGuard()

    // 信息条目 - 占位用，运营 / 文案可后续替换
    const infoItems = [
      {
        icon: 'sparkle',
        title: '持续更新',
        desc: '每周新增模板，紧跟行业趋势'
      },
      {
        icon: 'team',
        title: '服务用户',
        desc: '10,000+ 用户正在使用'
      },
      {
        icon: 'shield',
        title: '隐私保护',
        desc: '本地加密存储，隐私数据自主可控'
      }
    ]

    return () => (
      <section
        class="bottom-reveal-section"
        data-animate="reveal-up"
        data-animate-delay="0"
      >
        <div class="bottom-reveal-section__inner">
          <div class="bottom-reveal-section__head">
            <span class="bottom-reveal-section__eyebrow">READY TO START</span>
            <h2 class="bottom-reveal-section__title">从今天起，让简历为你代言</h2>
            <p class="bottom-reveal-section__subtitle">
              无需设计基础，3 步即可完成专业简历。立即体验 简历 智能简历制作平台。
            </p>
          </div>

          <ul class="bottom-reveal-section__list">
            {infoItems.map((item, index) => (
              <li
                class="bottom-reveal-section__item"
                data-animate="reveal-up-item"
                data-animate-delay={String((index + 1) * 120)}
              >
                <div class={`bottom-reveal-section__icon bottom-reveal-section__icon--${item.icon}`}>
                  <span class="bottom-reveal-section__icon-dot" />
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
              onClick={() => requireLogin(() => jumpCreateResume())}
            >
              立即开始制作
            </Button>
            <Button
              size="large"
              variant="outlined"
              class="bottom-reveal-section__cta-secondary"
              onClick={() => requireLogin(() => jumpWelcome())}
            >
              进入管理后台
            </Button>
          </div>
        </div>
      </section>
    )
  }
})
