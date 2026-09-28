import { computed, defineComponent, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getShareLandingSummary, type ShareLandingSummary } from '@/api/share'
import { PLATFORM_LABELS } from '@/constants/share'
import './HeroSection.scss'

/** 平台覆盖条静态兜底（接口失败时展示，去掉「其他」） */
const PLATFORM_CHIPS = Object.entries(PLATFORM_LABELS)
  .filter(([value]) => value !== 'OTHER')
  .map(([, label]) => label)

/** 统计区三项标签（顺序固定，值未就绪时数字位渲染骨架占位，布局不跳动） */
const STAT_LABELS = ['已收录资源', '覆盖网盘平台', '影视条目匹配'] as const

/** 骨架平台条占位 chip 的宽度档（错落模拟真实 chips 的长度差异） */
const PLATFORM_SKELETON_WIDTHS = ['lg', 'md', 'sm', 'md', 'lg', 'sm', 'md'] as const

export default defineComponent({
  name: 'HeroSection',
  setup() {
    const router = useRouter()
    const keyword = ref('')
    /** loading=骨架占位；ready=真实数据；failed=数字占位「--」/平台条静态兜底 */
    const summaryState = ref<'loading' | 'ready' | 'failed'>('loading')
    const summary = ref<ShareLandingSummary | null>(null)

    onMounted(async () => {
      try {
        const res = await getShareLandingSummary()
        if (res?.isSuccess()) {
          summary.value = res.getData()
          summaryState.value = 'ready'
          return
        }
      } catch {
        // 落 failed 兜底
      }
      summaryState.value = 'failed'
    })

    const statItems = computed(() => {
      const platformCount = summary.value
        ? summary.value.platforms.filter((p) => p.platform !== 'OTHER').length
        : null
      return STAT_LABELS.map((label) => {
        let value = '--'
        if (summaryState.value === 'ready' && summary.value) {
          value =
            label === '已收录资源'
              ? String(summary.value.stats.totalShares)
              : label === '覆盖网盘平台'
                ? String(platformCount ?? '--')
                : String(summary.value.stats.movieCount)
        }
        return { label, value }
      })
    })

    /** 平台覆盖条：ready 展示库内实际平台（按资源量降序）；failed 回退静态全量 */
    const platformChips = computed(() => {
      if (summaryState.value !== 'ready' || !summary.value) {
        return PLATFORM_CHIPS.map((label) => ({ key: label, label }))
      }
      return summary.value.platforms
        .filter((p) => p.platform !== 'OTHER')
        .map((p) => ({ key: p.platform, label: PLATFORM_LABELS[p.platform] ?? p.platform }))
    })

    /** 回车或点击按钮：带词跳转资源首页（share/home 读取 ?keyword= 预填首查） */
    const handleSearch = () => {
      const kw = keyword.value.trim()
      router.push({ path: '/share/home', query: kw ? { keyword: kw } : undefined })
    }

    return () => (
      <section class="hero-section">
        <div class="hero-section__inner">
          <p class="hero-section__eyebrow" data-animate="fade-up">攒点工具 · 网盘资源社区</p>
          <h1 class="hero-section__title" data-animate="fade-up" data-animate-delay="100">
            找网盘资源，来<span class="hero-section__title-accent">攒点</span>就够了
          </h1>
          <p class="hero-section__subtitle" data-animate="fade-up" data-animate-delay="200">
            汇聚主流网盘的优质资源，链接有效性实时检测，一键直达下载
          </p>

          <div class="hero-section__search" data-animate="fade-up" data-animate-delay="300">
            <input
              class="hero-section__search-input"
              type="search"
              v-model={keyword.value}
              placeholder="搜索影视、剧集、电子书…"
              aria-label="搜索网盘资源"
              onKeydown={(e: KeyboardEvent) => {
                if (e.key === 'Enter') handleSearch()
              }}
            />
            <button class="hero-section__search-btn" onClick={handleSearch}>
              搜索资源
            </button>
          </div>

          <ul class="hero-section__platforms" data-animate="fade-up" data-animate-delay="400">
            {summaryState.value === 'loading'
              ? PLATFORM_SKELETON_WIDTHS.map((width, i) => (
                  <li
                    key={`skeleton-${i}`}
                    class={`hero-section__platform-chip hero-section__platform-skeleton hero-section__platform-skeleton--${width}`}
                    aria-label="平台加载中"
                  />
                ))
              : platformChips.value.map((chip) => (
                  <li key={chip.key} class="hero-section__platform-chip">{chip.label}</li>
                ))}
          </ul>

          {/* 首帧即渲染骨架占位（不再等接口回来才插 DOM）。刻意不接 data-animate：
              landing 的 IntersectionObserver 在 dev/慢主线下触发可延迟数秒,占位 loading
              必须立即可见,不能陪跑入场动画（原数字后插 DOM 时代因此禁止接,同理保留） */}
          <dl class="hero-section__stats">
            {statItems.value.map((item) => (
              <div key={item.label} class="hero-section__stat">
                <dt class="hero-section__stat-label">{item.label}</dt>
                <dd class="hero-section__stat-value">
                  {summaryState.value === 'loading' ? (
                    <span class="hero-section__stat-skeleton" role="status" aria-label="统计加载中" />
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
