import { defineComponent, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button } from '@pkg/ui'
import { useRouter } from 'vue-router'
import { registerVisible, ensureRegisterModal } from '@/composables/authFlow'
import { IconRefresh, IconPlatforms, IconDetect } from './bottom-reveal-icons'
import './BottomRevealSection.scss'

/**
 * 底部信息展示区
 * - 完整模式：滚动到接近底部时从下方滑入，含大标题 + 三条信息 + 双 CTA
 * - compact 模式（单屏首页）：整块不渲染，避免「持续更新 / 多平台覆盖 / 失效检测」
 *   与报头统计、海报墙重复占文字；原有「浏览资源 / 注册」CTA 由海报墙
 *   「查看全部资源」与顶栏注册入口承接
 */
export default defineComponent({
  name: 'BottomRevealSection',
  props: {
    compact: { type: Boolean as PropType<boolean>, default: false }
  },
  setup(props) {
    const { t } = useI18n()
    const router = useRouter()

    if (props.compact) return () => null

    // icon 为小黑主题手绘 SVG（bottom-reveal-icons.tsx，ian-xiaohei 技能 IP 规范）
    const infoItems = [
      {
        Icon: IconRefresh,
        title: t('sharePublic.landing.cta1Title'),
        desc: t('sharePublic.landing.cta1Desc')
      },
      {
        Icon: IconPlatforms,
        title: t('sharePublic.landing.cta2Title'),
        desc: t('sharePublic.landing.cta2Desc')
      },
      {
        Icon: IconDetect,
        title: t('sharePublic.landing.cta3Title'),
        desc: t('sharePublic.landing.cta3Desc')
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
        class={[
          'bottom-reveal-section',
          { 'bottom-reveal-section--compact': props.compact }
        ]}
        data-animate={props.compact ? undefined : 'reveal-up'}
        data-animate-delay={props.compact ? undefined : '0'}
      >
        <div class="bottom-reveal-section__inner">
          {!props.compact && (
            <div class="bottom-reveal-section__head">
              <span class="bottom-reveal-section__eyebrow">READY TO EXPLORE</span>
              <h2 class="bottom-reveal-section__title">{t('sharePublic.landing.ctaTitle')}</h2>
              <p class="bottom-reveal-section__subtitle">
                {t('sharePublic.landing.ctaDesc')}
              </p>
            </div>
          )}

          <ul class="bottom-reveal-section__list">
            {infoItems.map((item, index) => (
              <li
                class="bottom-reveal-section__item"
                key={item.title}
                data-animate={props.compact ? undefined : 'reveal-up-item'}
                data-animate-delay={props.compact ? undefined : String((index + 1) * 120)}
              >
                <div class="bottom-reveal-section__icon">
                  <item.Icon />
                </div>
                <div class="bottom-reveal-section__item-body">
                  <h3 class="bottom-reveal-section__item-title">{item.title}</h3>
                  {!props.compact && <p class="bottom-reveal-section__item-desc">{item.desc}</p>}
                </div>
              </li>
            ))}
          </ul>

          {!props.compact && (
            <div class="bottom-reveal-section__actions">
              <Button
                type="primary"
                size="large"
                class="bottom-reveal-section__cta-primary"
                onClick={goShareHome}
              >
                {t('sharePublic.landing.ctaBrowse')}
              </Button>
              <Button
                size="large"
                variant="outlined"
                class="bottom-reveal-section__cta-secondary"
                onClick={openRegister}
              >
                {t('sharePublic.landing.ctaSignup')}
              </Button>
            </div>
          )}
        </div>
      </section>
    )
  }
})
