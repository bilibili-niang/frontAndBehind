import { computed, defineComponent, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Icon } from '@pkg/ui'
import { getShareLandingSummary, type ShareLandingSummary } from '@/api/share'
import './HeroSection.scss'

/** 统计区三项标签（顺序固定，值未就绪时数字位渲染骨架占位，布局不跳动） */
const STAT_KEYS = ['sharePublic.landing.statShares', 'sharePublic.landing.statPlatforms', 'sharePublic.landing.statMovies'] as const

/**
 * 首页报头（刊头）：左对齐价值主张 + 搜索，右侧竖排「数据栏」承接真实统计
 * - 刻意打破居中对称：标题/搜索左对齐，统计做成报刊式 ledger 侧栏，避免「英雄指标模板」脸
 * - 不渲染 eyebrow / 副标题 / 平台 chips，避免与顶栏品牌、统计与海报区重复
 * - 数字位首帧即渲染骨架占位，接口回来后无缝替换为真实统计
 */
export default defineComponent({
  name: 'HeroSection',
  setup() {
    // ---- 状态：搜索词 / 输入引用 / 摘要数据与其三态 ----
    const { t } = useI18n()
    const router = useRouter()
    const keyword = ref('')
    const searchInput = ref<HTMLInputElement | null>(null)
    /** loading=骨架占位；ready=真实数据；failed=数字占位「--」 */
    const summaryState = ref<'loading' | 'ready' | 'failed'>('loading')
    const summary = ref<ShareLandingSummary | null>(null)

    onMounted(async () => {
      const res = await getShareLandingSummary()
      // 失败 toast 已由 api 层统一提示；置 failed 态展示「--」占位
      if (res?.isSuccess()) {
        summary.value = res.getData()
        summaryState.value = 'ready'
        return
      }
      summaryState.value = 'failed'
    })

    // ---- 派生展示数据：统计数字 ----
    const statItems = computed(() => {
      const platformCount = summary.value
        ? summary.value.platforms.filter((p) => p.platform !== 'OTHER').length
        : null
      return STAT_KEYS.map((key) => {
        let value = '--'
        if (summaryState.value === 'ready' && summary.value) {
          value =
            key === 'sharePublic.landing.statShares'
              ? String(summary.value.stats.totalShares)
              : key === 'sharePublic.landing.statPlatforms'
                ? String(platformCount ?? '--')
                : String(summary.value.stats.movieCount)
        }
        return { key, label: t(key), value }
      })
    })

    // ---- 交互 / 主渲染 ----
    /** 回车或点击按钮：带词跳转资源首页（share/home 读取 ?keyword= 预填首查） */
    const handleSearch = () => {
      const kw = keyword.value.trim()
      router.push({ path: '/share/home', query: kw ? { keyword: kw } : undefined })
    }

    /** 显式清空：与首页/搜索页 × 清空交互对齐；不用 type=search 以免与浏览器原生 × 重复 */
    const handleClear = () => {
      keyword.value = ''
      searchInput.value?.focus()
    }

    return () => (
      <section class="hero-section">
        <div class="hero-section__masthead">
          <div class="hero-section__lead" data-animate="fade-up">
            <h1 class="hero-section__title">
              {t('sharePublic.landing.titlePre')}
              <span class="hero-section__title-accent">{t('sharePublic.landing.titleAccent')}</span>
              {t('sharePublic.landing.titlePost')}
            </h1>

            <div class="hero-section__search" data-animate="fade-up" data-animate-delay="100">
              <input
                ref={searchInput}
                class="hero-section__search-input"
                type="text"
                v-model={keyword.value}
                placeholder={t('sharePublic.landing.searchPlaceholder')}
                aria-label={t('sharePublic.landing.searchAria')}
                onKeydown={(e: KeyboardEvent) => {
                  if (e.key === 'Enter') handleSearch()
                }}
              />
              {keyword.value && (
                <button
                  class="hero-section__search-clear"
                  type="button"
                  aria-label={t('sharePublic.landing.clearSearchAria')}
                  onClick={handleClear}
                >
                  <Icon name="close" />
                </button>
              )}
              <button class="hero-section__search-btn" onClick={handleSearch}>
                {t('sharePublic.landing.searchBtn')}
              </button>
            </div>
          </div>

          {/* 数据栏：报刊式侧栏，label 在左、数字在右带点线引导，规避三列居中大数字的模板感。
              刻意不接 data-animate：landing 的 IntersectionObserver 延迟触发会让占位陪跑入场动画 */}
          <dl class="hero-section__ledger" aria-label={t('sharePublic.landing.statsAria')}>
            {statItems.value.map((item) => (
              <div key={item.key} class="hero-section__stat">
                <dt class="hero-section__stat-label">{item.label}</dt>
                <span class="hero-section__stat-leader" aria-hidden="true" />
                <dd class="hero-section__stat-value">
                  {summaryState.value === 'loading' ? (
                    <span class="hero-section__stat-skeleton" role="status" aria-label={t('sharePublic.landing.statLoadingAria')} />
                  ) : (
                    item.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    )
  }
})
