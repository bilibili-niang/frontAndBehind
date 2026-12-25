import { computed, defineComponent, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { tmdbImageUrl } from '@pkg/utils'
import { PLATFORM_LABELS } from '@pkg/config'
import { PosterCard } from '@pkg/core'
import { formatBytes } from '@/views/share/detail/utils'
import { FALLBACK_PLATFORM_ICON, PLATFORM_ICONS } from '@/constants/platformIcons'
import { useLandingRandomWorks } from '@/composables/useLandingRandomWorks'
import './HotResourcesSection.scss'

/** 单屏海报墙展示张数（与底部网盘卡片拼贴同源同批） */
const POSTER_SIZE = 4

/**
 * 落地页随机作品海报墙（单屏版）
 * - 调作品聚合接口 sort=random + matchedOnly，每次访问随机取 4 部已匹配作品
 * - 与底部功能切换卡片共享 useLandingRandomWorks 单例，只发一次请求、同一批海报
 * - 复用 @pkg/core PosterCard：自带 3D 倾斜 + 背景视差 hover，info 槽在 hover 时
 *   展开作品标题、评分/大小、年份/版本与网盘平台图标（结构对齐 WorkCardItem）
 * - 海报在新标签页打开作品详情，保留首页功能切换态
 * - 三态：骨架屏（加载）/ 贴纸墙（有数据）/ 空态文案（接口空或失败）
 */
export default defineComponent({
  name: 'HotResourcesSection',
  setup() {
    const { t } = useI18n()
    const router = useRouter()
    const { list, loading, ensureLandingRandomWorks } = useLandingRandomWorks()

    onMounted(() => {
      void ensureLandingRandomWorks()
    })

    /** 解析带 VITE_APP_PUBLIC_BASE 的完整浏览器路径，供新标签页 <a> 使用 */
    const resolveHref = (path: string) => router.resolve(path).href

    /** 与底部拼贴同源的 4 张海报（保留 work 数据供 hover 信息层与跳转使用） */
    const posterWorks = computed(() =>
      list.value
        .filter((work) => Boolean(work.posterPath))
        .slice(0, POSTER_SIZE)
        .map((work) => ({ work, src: tmdbImageUrl(work.posterPath as string) ?? '' }))
        .filter((item) => Boolean(item.src))
    )

    /** 点击海报进入详情：workId 优先，历史卡兜底资源详情 */
    const workHref = (work: (typeof list.value)[number]) =>
      resolveHref(work.workId ? `/share/work/${work.workId}` : `/share/detail/${work.id}`)

    return () => (
      <section class="hot-resources-section" id="resources">
        <div class="hot-resources-section__inner">
          <div class="hot-resources-section__header" data-animate="fade-up">
            <h2 class="hot-resources-section__title">{t('sharePublic.landing.hotTitle')}</h2>
            {posterWorks.value.length > 0 && (
              <a
                class="hot-resources-section__more-btn"
                href={resolveHref('/share/home')}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('sharePublic.landing.viewAll')}
              </a>
            )}
          </div>

          {loading.value ? (
            <div class="hot-resources-section__wall" aria-busy="true">
              {Array.from({ length: POSTER_SIZE }, (_, i) => (
                <div key={i} class="hot-resources-section__skeleton" />
              ))}
            </div>
          ) : posterWorks.value.length > 0 ? (
            <div class="hot-resources-section__wall">
              {posterWorks.value.map(({ work, src }) => (
                <PosterCard
                  key={work.workId || work.id}
                  rootClass="hot-resources-section__poster"
                  image={src}
                  href={workHref(work)}
                  ariaLabel={
                    work.displayTitle || work.title || t('sharePublic.landing.hotTitle')
                  }
                  lazy={false}
                  tilt={{ maxTilt: 8, maxShift: 10 }}
                >
                  {{
                    /** hover 展开的作品信息层：标题 + 评分/大小 + 年份/版本 + 网盘平台图标 */
                    info: () => (
                      <>
                        <div class="card-info-head">
                          <span class="resource-card__tag resource-card__status resource-card__status--valid">
                            {t('sharePublic.card.work.versionN', { n: work.versionCount })}
                          </span>
                          <span class="resource-card__tag resource-card__platform card-info-platform">
                            {work.year
                              ? t('sharePublic.card.work.yearN', { y: work.year })
                              : t('sharePublic.card.work.workTag')}
                          </span>
                        </div>
                        <h3 class="card-info-title">{work.displayTitle || work.title}</h3>
                        <div class="card-info-meta-line">
                          <span>
                            {work.rating
                              ? t('sharePublic.card.work.scoreN', {
                                  v: Number(work.rating).toFixed(1)
                                })
                              : t('sharePublic.card.work.noScore')}
                          </span>
                          {work.totalSize != null && <span>{formatBytes(work.totalSize)}</span>}
                        </div>
                        <div class="card-info-secondary">
                          <div class="card-info-meta">
                            <span>
                              {t('sharePublic.card.work.viewN', { n: work.viewCount })}
                            </span>
                          </div>
                          <div class="card-info-footer">
                            <span class="card-info-platform-icons">
                              {work.platforms.map((p) => {
                                const label = PLATFORM_LABELS[p] ?? p
                                return (
                                  <img
                                    key={p}
                                    class="card-info-platform-icon"
                                    src={PLATFORM_ICONS[p] ?? FALLBACK_PLATFORM_ICON}
                                    alt={label}
                                    title={label}
                                  />
                                )
                              })}
                            </span>
                          </div>
                        </div>
                      </>
                    )
                  }}
                </PosterCard>
              ))}
            </div>
          ) : (
            <p class="hot-resources-section__empty">{t('sharePublic.landing.hotEmpty')}</p>
          )}
        </div>
      </section>
    )
  }
})
