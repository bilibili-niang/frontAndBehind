import { defineComponent, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLandingRandomWorks } from '@/composables/useLandingRandomWorks'
import './FeatureSwitchSection.scss'

/** 首页可选功能键；后续新增功能在此扩展联合类型 */
export type LandingFeatureKey = 'share' | 'resume'

/** 功能注册表条目：展示文案由 i18n 驱动，不写死具体语言 */
interface LandingFeatureMeta {
  key: LandingFeatureKey
  labelKey: string
}

/** 仅注册本次落地的功能；卡片栏由注册表驱动，未注册项不会渲染 */
const LANDING_FEATURES: LandingFeatureMeta[] = [
  {
    key: 'share',
    labelKey: 'sharePublic.landing.featureShareLabel'
  },
  {
    key: 'resume',
    labelKey: 'sharePublic.landing.featureResumeLabel'
  }
]

/**
 * 首页底部功能切换卡片栏（单屏相对定位）
 * - 注册表驱动，当前仅「网盘资源分享」「简历编写」两张卡片，不渲染占位项
 * - 网盘卡片背景复用主展示区随机资源海报拼贴（同源单次请求），简历卡片用纯 CSS 纸张示意
 * - tablist 语义：aria-selected + roving tabindex + 左右方向键/Home/End 切换
 * - 选中态用主题色边框 + 顶部点线 + 右上角「当前」角标表达
 */
export default defineComponent({
  name: 'FeatureSwitchSection',
  props: {
    active: { type: String as PropType<LandingFeatureKey>, required: true },
    onSelect: { type: Function as PropType<(key: LandingFeatureKey) => void>, required: true }
  },
  setup(props) {
    const { t } = useI18n()
    const { loading, posterPreviews } = useLandingRandomWorks()

    /** 网盘卡片预览：加载中骨架 / 海报拼贴 / 空态纸纹 */
    const renderSharePreview = () => {
      if (loading.value) {
        return <div class="feature-switch-section__preview-skeleton" aria-hidden="true" />
      }
      if (posterPreviews.value.length === 0) {
        return <div class="feature-switch-section__preview-empty" aria-hidden="true" />
      }
      return (
        <div
          class="feature-switch-section__collage"
          aria-hidden="true"
        >
          {posterPreviews.value.map((src, index) => (
            <div key={`${src}-${index}`} class="feature-switch-section__collage-cell">
              <img
                class="feature-switch-section__collage-img"
                src={src}
                alt=""
                loading="lazy"
                onError={(e: Event) => {
                  ;(e.currentTarget as HTMLImageElement).classList.add('feature-switch-section__collage-img--broken')
                }}
              />
            </div>
          ))}
        </div>
      )
    }

    /** 简历卡片预览：纯 CSS 板报纸张缩略，零新增图片资源 */
    const renderResumePreview = () => (
      <div class="feature-switch-section__paper" aria-hidden="true">
        <div class="feature-switch-section__paper-head">
          <span class="feature-switch-section__paper-name" />
          <span class="feature-switch-section__paper-role" />
        </div>
        <div class="feature-switch-section__paper-rule" />
        <div class="feature-switch-section__paper-line" />
        <div class="feature-switch-section__paper-line feature-switch-section__paper-line--wide" />
        <div class="feature-switch-section__paper-line" />
        <div class="feature-switch-section__paper-rule" />
        <div class="feature-switch-section__paper-line feature-switch-section__paper-line--wide" />
        <div class="feature-switch-section__paper-line" />
      </div>
    )

    /** tablist 键盘导航：左右方向键循环、Home/End 跳首尾，并同步焦点 */
    const handleKeyDown = (event: KeyboardEvent, index: number) => {
      const last = LANDING_FEATURES.length - 1
      let next = index
      if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
      else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = last
      else return

      event.preventDefault()
      props.onSelect(LANDING_FEATURES[next].key)
      const grid = (event.currentTarget as HTMLElement).parentElement
      const nextTab = grid?.querySelectorAll<HTMLButtonElement>('.feature-switch-section__card')[next]
      nextTab?.focus()
    }

    const renderCard = (feature: LandingFeatureMeta, index: number) => {
      const isActive = props.active === feature.key
      return (
        <button
          key={feature.key}
          id={`feature-tab-${feature.key}`}
          type="button"
          role="tab"
          aria-selected={isActive}
          aria-controls="landing-feature-stage"
          tabindex={isActive ? 0 : -1}
          class={[
            'feature-switch-section__card',
            { 'feature-switch-section__card--active': isActive }
          ]}
          onClick={() => props.onSelect(feature.key)}
          onKeydown={(e: KeyboardEvent) => handleKeyDown(e, index)}
        >
          <div class="feature-switch-section__preview">
            {feature.key === 'share' ? renderSharePreview() : renderResumePreview()}
          </div>
          <div class="feature-switch-section__body">
            <span class="feature-switch-section__index" aria-hidden="true" />
            <span class="feature-switch-section__label">{t(feature.labelKey)}</span>
          </div>
          {isActive && (
            <span class="feature-switch-section__badge">{t('sharePublic.landing.featureCurrent')}</span>
          )}
        </button>
      )
    }

    return () => (
      <section class="feature-switch-section" id="features">
        <div class="feature-switch-section__inner">
          <header class="feature-switch-section__header">
            <h2 class="feature-switch-section__title">{t('sharePublic.landing.featureTitle')}</h2>
          </header>
          <div class="feature-switch-section__grid" role="tablist" aria-label={t('sharePublic.landing.featureTitle')}>
            {LANDING_FEATURES.map(renderCard)}
          </div>
        </div>
      </section>
    )
  }
})
