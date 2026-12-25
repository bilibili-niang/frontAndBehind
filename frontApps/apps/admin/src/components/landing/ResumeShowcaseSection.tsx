import { defineComponent } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Button } from '@pkg/ui'
import { useLoginGuard } from '@pkg/core'
import './ResumeShowcaseSection.scss'

/** 简历展示区三条卖点对应的文案键 */
const RESUME_POINTS = [
  { titleKey: 'sharePublic.landing.resumePoint1Title', descKey: 'sharePublic.landing.resumePoint1Desc' },
  { titleKey: 'sharePublic.landing.resumePoint2Title', descKey: 'sharePublic.landing.resumePoint2Desc' },
  { titleKey: 'sharePublic.landing.resumePoint3Title', descKey: 'sharePublic.landing.resumePoint3Desc' }
] as const

/**
 * 首页「简历编写」功能主展示区（板报风）
 * - 与网盘资源分享展示区对等占位，选中简历卡片后由 <Transition> 切入
 * - 不嵌入 B 端简历列表或编辑器，提供介绍 + 纸张视觉示意 + 登录守卫 CTA
 * - CTA 复用 useLoginGuard().requireLogin：未登录弹登录窗，登录后跳目标路由
 */
export default defineComponent({
  name: 'ResumeShowcaseSection',
  setup() {
    const { t } = useI18n()
    const router = useRouter()
    const { requireLogin } = useLoginGuard()

    const goCreate = () => {
      requireLogin(() => {
        void router.push('/resume/create')
      })
    }

    const goHome = () => {
      requireLogin(() => {
        void router.push('/resume/home')
      })
    }

    return () => (
      <section class="resume-showcase-section">
        <div class="resume-showcase-section__inner">
          <div class="resume-showcase-section__copy">
            <p class="resume-showcase-section__eyebrow">{t('sharePublic.landing.resumeEyebrow')}</p>
            <h1 class="resume-showcase-section__title">
              {t('sharePublic.landing.resumeTitlePre')}
              <span class="resume-showcase-section__title-accent">{t('sharePublic.landing.resumeTitleAccent')}</span>
              {t('sharePublic.landing.resumeTitlePost')}
            </h1>
            <p class="resume-showcase-section__subtitle">{t('sharePublic.landing.resumeSubtitle')}</p>

            <ul class="resume-showcase-section__points">
              {RESUME_POINTS.map((point) => (
                <li key={point.titleKey} class="resume-showcase-section__point">
                  <span class="resume-showcase-section__point-title">{t(point.titleKey)}</span>
                  <span class="resume-showcase-section__point-desc">{t(point.descKey)}</span>
                </li>
              ))}
            </ul>

            <div class="resume-showcase-section__actions">
              <Button type="primary" size="large" onClick={goCreate}>
                {t('sharePublic.landing.resumeCtaCreate')}
              </Button>
              <Button size="large" variant="outlined" onClick={goHome}>
                {t('sharePublic.landing.resumeCtaHome')}
              </Button>
            </div>
          </div>

          <div class="resume-showcase-section__visual" aria-hidden="true">
            <div class="resume-showcase-section__paper">
              <div class="resume-showcase-section__paper-head">
                <span class="resume-showcase-section__paper-name" />
                <span class="resume-showcase-section__paper-role" />
                <span class="resume-showcase-section__paper-contact" />
              </div>
              <div class="resume-showcase-section__paper-rule" />
              <div class="resume-showcase-section__paper-section-title" />
              <div class="resume-showcase-section__paper-line" />
              <div class="resume-showcase-section__paper-line resume-showcase-section__paper-line--wide" />
              <div class="resume-showcase-section__paper-line" />
              <div class="resume-showcase-section__paper-rule" />
              <div class="resume-showcase-section__paper-section-title" />
              <div class="resume-showcase-section__paper-line resume-showcase-section__paper-line--wide" />
              <div class="resume-showcase-section__paper-line" />
              <div class="resume-showcase-section__paper-rule" />
              <div class="resume-showcase-section__paper-section-title" />
              <div class="resume-showcase-section__paper-line" />
              <div class="resume-showcase-section__paper-line resume-showcase-section__paper-line--wide" />
            </div>
            <span class="resume-showcase-section__paper-tag">{t('sharePublic.landing.resumePaperLabel')}</span>
          </div>
        </div>
      </section>
    )
  }
})
