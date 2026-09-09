/**
 * 分享详情弹窗内容（页面私有组件）
 *
 * 信息架构（page-design 分桶）：
 * 头部主视觉（海报/标题/标签/双状态徽章/meta）→ 链接检测 → 影视信息 → 更多数据（调试溯源字段，默认折叠）
 * 遵循：style-writing（完整类名 / 全 CSS 变量 / 无行内样式）、语义色只表状态
 */
import { defineComponent, ref, type PropType } from 'vue'
import { Button } from '@pkg/ui'
import { useCopy } from '@pkg/utils'
import {
  LINK_STATUS,
  SHARE_STATUS,
  SOURCE_TYPE_TAG_LABEL,
  PLATFORM_LABELS
} from '@/constants/share'
import './index.scss'

type ShareDetailRecord = Record<string, any>
type CategoryOption = { id: string; name: string }

/** 状态徽章语义档位（success/warning/danger/default，类名完整拼接 tone） */
const SHARE_STATUS_BADGE: Record<number, { label: string; tone: string }> = {
  [SHARE_STATUS.ONLINE]: { label: '已上架', tone: 'success' },
  [SHARE_STATUS.OFFLINE]: { label: '已下架', tone: 'default' },
  [SHARE_STATUS.DELETED]: { label: '已删除', tone: 'danger' }
}

const LINK_STATUS_BADGE: Record<number, { label: string; tone: string }> = {
  [LINK_STATUS.UNCHECKED]: { label: '未检测', tone: 'default' },
  [LINK_STATUS.VALID]: { label: '链接有效', tone: 'success' },
  [LINK_STATUS.INVALID]: { label: '链接失效', tone: 'danger' },
  [LINK_STATUS.ERROR]: { label: '链接异常', tone: 'warning' }
}

const formatTime = (value?: string | null) => (value ? new Date(value).toLocaleString() : '')

export default defineComponent({
  name: 'ShareDetailModal',
  props: {
    detail: { type: Object as PropType<ShareDetailRecord>, required: true },
    categories: { type: Array as PropType<CategoryOption[]>, default: () => [] }
  },
  setup(props) {
    const { copy } = useCopy()
    const overviewExpanded = ref(false)
    const moreExpanded = ref(false)

    const detail = props.detail || {}
    const tmdb = detail.tmdbMeta as ShareDetailRecord | undefined
    const categoryName = props.categories.find((item: any) => item.id === detail.categoryId)?.name
    const sourceLabel = SOURCE_TYPE_TAG_LABEL[detail.sourceType]?.label || detail.sourceType
    const statusBadge = SHARE_STATUS_BADGE[detail.status]
    const linkBadge = LINK_STATUS_BADGE[detail.linkStatus]
    const checked = Boolean(detail.linkCheckedAt)

    const renderBadge = (item: { label: string; tone: string }, key: string) => (
      <span key={key} class={`share-detail-badge share-detail-badge-${item.tone}`}>{item.label}</span>
    )

    const renderField = (label: string, value: any, options?: { copyText?: string; empty?: boolean }) => (
      <div class="share-detail-field">
        <span class="share-detail-field-label">{label}</span>
        <span class={{ 'share-detail-field-value': true, 'share-detail-field-value-empty': options?.empty }}>
          {value}
          {options?.copyText && (
            <button class="share-detail-copy" type="button" onClick={() => copy(options.copyText!)}>
              复制
            </button>
          )}
        </span>
      </div>
    )

    return () => {
      const overviewLong = Boolean(tmdb?.overview && tmdb.overview.length > 90)
      return (
        <div class="share-detail">
          <div class="share-detail-header">
            {tmdb?.posterPath ? (
              <img
                class="share-detail-header-poster"
                src={tmdbImageUrl(tmdb.posterPath, "w185")}
                alt={`${detail.title || ''} 海报`}
              />
            ) : (
              <div class="share-detail-header-poster-empty">暂无海报</div>
            )}
            <div class="share-detail-header-info">
              <h3 class="share-detail-header-title">{detail.title || '未命名资源'}</h3>
              <div class="share-detail-header-tags">
                {detail.platform && <span class="share-detail-chip">{PLATFORM_LABELS[detail.platform] || detail.platform}</span>}
                {categoryName && <span class="share-detail-chip">{categoryName}</span>}
                {sourceLabel && <span class="share-detail-chip">{sourceLabel}</span>}
              </div>
              <div class="share-detail-header-status">
                {statusBadge && renderBadge(statusBadge, 'status')}
                {linkBadge && renderBadge(linkBadge, 'linkStatus')}
              </div>
              <div class="share-detail-header-meta">
                <span>浏览 {detail.viewCount ?? 0} 次</span>
                {detail.createdAt && <span>发布于 {formatTime(detail.createdAt)}</span>}
              </div>
            </div>
          </div>

          <section class="share-detail-section">
            <h4 class="share-detail-section-title">链接检测</h4>
            <div class="share-detail-check">
              <span class="share-detail-check-reason">
                {checked
                  ? detail.linkCheckReason || '未记录判定原因'
                  : '该链接尚未检测过，可点击下方「检测此链接」获取可用性结论'}
              </span>
            </div>
            {checked && renderField('检测时间', formatTime(detail.linkCheckedAt))}
            {renderField('网盘地址', detail.url || '—', { copyText: detail.url, empty: !detail.url })}
            {renderField('提取码', detail.extractCode || '—', {
              copyText: detail.extractCode || undefined,
              empty: !detail.extractCode
            })}
          </section>

          {(detail.recoveryPages?.length ?? 0) > 0 && (
            <section class="share-detail-section">
              <h4 class="share-detail-section-title">找回记录</h4>
              <div class="share-detail-recovery">
                {detail.recoveryPages.map((p: any, i: number) => (
                  <div key={i} class="share-detail-recovery-item">
                    <div class="share-detail-recovery-item-head">
                      <span class={`share-detail-recovery-outcome share-detail-recovery-outcome--${p.outcome === 'recovered' ? 'ok' : 'miss'}`}>
                        {p.outcome === 'recovered'
                          ? '已找回'
                          : p.outcome === 'verify-failed'
                            ? '候选码验证失败'
                            : p.outcome === 'no-index-page'
                              ? '未命中收录页'
                              : '收录页未配到码'}
                      </span>
                      <span class="share-detail-recovery-time">{formatTime(p.checkedAt)}</span>
                    </div>
                    {p.pageUrl && (
                      <a class="share-detail-recovery-link" href={p.pageUrl} target="_blank" rel="noopener">
                        {p.pageUrl}
                      </a>
                    )}
                    {(p.candidates?.length ?? 0) > 0 && (
                      <div class="share-detail-recovery-codes">
                        {p.candidates.map((c: any, j: number) => (
                          <span key={j} class={{ 'share-detail-recovery-code': true, 'share-detail-recovery-code--ok': c.ok }}>
                            {c.code}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {tmdb && (
            <section class="share-detail-section">
              <h4 class="share-detail-section-title">影视信息</h4>
              <div class="share-detail-rating">
                {tmdb.voteAverage != null && (
                  <>
                    <span class="share-detail-rating-number">{tmdb.voteAverage}</span>
                    <span class="share-detail-rating-max">/ 10</span>
                  </>
                )}
                <span class="share-detail-rating-meta">
                  {tmdb.mediaType === 'tv' ? '剧集' : '电影'}
                  {tmdb.year ? ` · ${tmdb.year}` : ''}
                </span>
              </div>
              {Array.isArray(tmdb.genres) && tmdb.genres.length > 0 && (
                <div class="share-detail-genres">
                  {tmdb.genres.map((genre: string) => (
                    <span key={genre} class="share-detail-genre">{genre}</span>
                  ))}
                </div>
              )}
              {tmdb.releaseDate && renderField('上映日期', tmdb.releaseDate)}
              {tmdb.overview && (
                <>
                  <p
                    class={{
                      'share-detail-overview': true,
                      'share-detail-overview-expanded': overviewExpanded.value
                    }}
                  >
                    {tmdb.overview}
                  </p>
                  {overviewLong && (
                    <Button
                      class="share-detail-toggle"
                      type="text"
                      onClick={() => (overviewExpanded.value = !overviewExpanded.value)}
                    >
                      {overviewExpanded.value ? '收起' : '展开全部'}
                    </Button>
                  )}
                </>
              )}
            </section>
          )}

          <section class="share-detail-section">
            <Button class="share-detail-toggle" type="text" onClick={() => (moreExpanded.value = !moreExpanded.value)}>
              {moreExpanded.value ? '收起来源数据' : '更多来源数据'}
            </Button>
            {moreExpanded.value && (
              <div class="share-detail-more">
                {tmdb?.originalTitle && renderField('原始标题', tmdb.originalTitle)}
                {tmdb?.tmdbId && renderField('TMDB ID', tmdb.tmdbId)}
                {tmdb && renderField('是否匹配', tmdb.notFound ? '未匹配' : '已匹配')}
                {detail.searchQuery && renderField('搜索关键词', detail.searchQuery)}
                {detail.source && renderField('来源地址', detail.source)}
                {detail.taskId && renderField('关联任务', detail.taskId)}
                {detail.urlHash && renderField('URL Hash', detail.urlHash)}
              </div>
            )}
          </section>
        </div>
      )
    }
  }
})
