import { computed, defineComponent, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getShareStats, listSharePlatforms, type SharePlatformOption, type ShareStats } from '@/api/share'
import { PLATFORM_LABELS } from '@/constants/share'
import './HeroSection.scss'

/** 平台覆盖条静态兜底（接口未就绪/失败时展示，去掉「其他」） */
const PLATFORM_CHIPS = Object.entries(PLATFORM_LABELS)
  .filter(([value]) => value !== 'OTHER')
  .map(([, label]) => label)

export default defineComponent({
  name: 'HeroSection',
  setup() {
    const router = useRouter()
    const keyword = ref('')
    const stats = ref<ShareStats | null>(null)
    // 库内实际有资源的平台（/share/platforms）；null = 未就绪或失败，回退静态全量
    const platforms = ref<SharePlatformOption[] | null>(null)

    onMounted(async () => {
      const [statsRes, platformsRes] = await Promise.allSettled([getShareStats(), listSharePlatforms()])
      if (statsRes.status === 'fulfilled' && statsRes.value?.isSuccess()) stats.value = statsRes.value.getData()
      if (platformsRes.status === 'fulfilled' && platformsRes.value?.isSuccess()) {
        platforms.value = (platformsRes.value.getData() ?? []).filter((p) => p.platform !== 'OTHER')
      }
    })

    const statItems = computed(() => {
      if (!stats.value) return []
      return [
        { value: String(stats.value.totalShares), label: '已收录资源' },
        // 与平台条同源（/share/platforms 实际平台数）——stats 的 platformCount 是
        // 全部上架资源 distinct 口径（含 OTHER），与平台条条数会自相矛盾
        { value: String(platforms.value?.length ?? stats.value.platformCount), label: '覆盖网盘平台' },
        { value: String(stats.value.movieCount), label: '影视条目匹配' }
      ]
    })

    /** 平台覆盖条：优先展示库内实际平台（接口按资源量降序），未就绪回退静态全量 */
    const platformChips = computed(() => {
      if (!platforms.value) return PLATFORM_CHIPS.map((label) => ({ key: label, label }))
      return platforms.value.map((p) => ({ key: p.platform, label: PLATFORM_LABELS[p.platform] ?? p.platform }))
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
            {platformChips.value.map((chip) => (
              <li key={chip.key} class="hero-section__platform-chip">{chip.label}</li>
            ))}
          </ul>

          {/* stats 由接口返回后动态渲染,不能接 data-animate:
              landing 的 IntersectionObserver 只在挂载时收集一次,后插元素永不触发会一直透明 */}
          {statItems.value.length > 0 && (
            <dl class="hero-section__stats">
              {statItems.value.map((item) => (
                <div key={item.label} class="hero-section__stat">
                  <dt class="hero-section__stat-label">{item.label}</dt>
                  <dd class="hero-section__stat-value">{item.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>
    )
  }
})
