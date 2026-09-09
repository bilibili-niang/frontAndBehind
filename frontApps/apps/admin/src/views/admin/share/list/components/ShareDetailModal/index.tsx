/**
 * 分享详情弹窗内容（页面私有组件）
 *
 * 信息架构（page-design 分桶）：
 * 头部主视觉（海报/标题/评分/标签/双状态徽章/meta + 链接检测结论与地址）→ 找回记录
 * → 资源树（默认折叠）→ 影视信息 → 更多来源数据（调试溯源字段，默认折叠）
 * 遵循：style-writing（完整类名 / 全 CSS 变量 / 无行内样式）、语义色只表状态、反馈就近不弹 toast
 * 根类名带 admin- 前缀：避免与 C 端分享详情页的 .share-detail 全局样式撞车
 */
import { defineComponent, nextTick, onMounted, onUnmounted, ref, watch, type PropType } from 'vue'
import { Button } from '@pkg/ui'
import { tmdbImageUrl } from '@pkg/utils'
import type { FileTreeNode } from '@/api/share'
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

/** 评分保留 1 位小数（库内存原始精度，如 8.082） */
const formatRating = (value: unknown) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed.toFixed(1) : ''
}

/** 字节数 → 人类可读大小 */
const formatSize = (bytes: unknown) => {
  const size = Number(bytes)
  if (!Number.isFinite(size) || size < 0) return '大小未知'
  if (size < 1024) return `${size} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = size
  let unit = 'B'
  for (const next of units) {
    if (value < 1024) break
    value /= 1024
    unit = next
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${unit}`
}

/**
 * 剥离 linkCheckReason 内的 [key:value] 调试标记，只留人类可读结论；
 * 标记块降级到「更多来源数据 · 检测明细」展示
 */
const parseCheckReason = (reason?: string | null) => {
  const raw = (reason || '').trim()
  if (!raw) return { verdict: '', details: [] as string[] }
  const details = [...raw.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1])
  const verdict = raw.replace(/\[[^\]]*\]/g, '').trim()
  return { verdict: verdict || details.join('；'), details }
}

export default defineComponent({
  name: 'ShareDetailModal',
  props: {
    detail: { type: Object as PropType<ShareDetailRecord>, required: true },
    categories: { type: Array as PropType<CategoryOption[]>, default: () => [] }
  },
  setup(props) {
    const overviewExpanded = ref(false)
    const moreExpanded = ref(false)
    const treeExpanded = ref(false)
    /** 就近反馈：刚复制完成的字段 key，短暂高亮后复原 */
    const copiedKey = ref('')
    const copiedOk = ref(true)
    let copiedTimer: ReturnType<typeof setTimeout> | null = null

    // 简介折叠：按真实溢出判断（字数启发式在窄行宽下会误判「展开了却没多字」）
    const overviewRef = ref<HTMLElement | null>(null)
    const overviewClamped = ref(false)
    const measureOverview = () => {
      const el = overviewRef.value
      overviewClamped.value = Boolean(el && el.scrollHeight > el.clientHeight + 1)
    }
    watch(overviewExpanded, () => nextTick(measureOverview))
    onMounted(() => {
      measureOverview()
      window.addEventListener('resize', measureOverview)
    })
    onUnmounted(() => window.removeEventListener('resize', measureOverview))

    // 剪贴板写入：优先生命周期安全的本地实现（不弹全局 toast），execCommand 兜底非安全上下文
    const writeClipboard = async (text: string) => {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        const input = document.createElement('input')
        input.value = text
        document.body.appendChild(input)
        input.select()
        const ok = document.execCommand('Copy')
        document.body.removeChild(input)
        return ok
      }
    }

    const copyField = async (key: string, text: string) => {
      const ok = await writeClipboard(text)
      copiedOk.value = ok
      copiedKey.value = key
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copiedKey.value = ''
        copiedTimer = null
      }, 1600)
    }

    onUnmounted(() => {
      if (copiedTimer) clearTimeout(copiedTimer)
    })

    const detail = props.detail || {}
    const tmdb = detail.tmdbMeta as ShareDetailRecord | undefined
    const fileTree = detail.fileTree as ShareDetailRecord | null | undefined
    const treeRoot = (fileTree?.tree || null) as FileTreeNode | null
    const categoryName = props.categories.find((item: any) => item.id === detail.categoryId)?.name
    const sourceLabel = SOURCE_TYPE_TAG_LABEL[detail.sourceType]?.label || detail.sourceType
    const statusBadge = SHARE_STATUS_BADGE[detail.status]
    const linkBadge = LINK_STATUS_BADGE[detail.linkStatus]
    const linkTone = linkBadge?.tone || 'default'
    const checked = Boolean(detail.linkCheckedAt)
    const { verdict, details: checkDetails } = parseCheckReason(detail.linkCheckReason)

    const renderBadge = (item: { label: string; tone: string }, key: string) => (
      <span key={key} class={`share-detail-badge share-detail-badge-${item.tone}`}>{item.label}</span>
    )

    const renderField = (label: string, value: any, options?: { copyText?: string; empty?: boolean }) => {
      const copyKey = options?.copyText ? label : ''
      return (
        <div class="share-detail-field">
          <span class="share-detail-field-label">{label}</span>
          <span class={{ 'share-detail-field-value': true, 'share-detail-field-value-empty': options?.empty }}>
            {value}
            {options?.copyText && (
              <button
                class={{
                  'share-detail-copy': true,
                  'share-detail-copy-done': copiedKey.value === copyKey && copiedOk.value,
                  'share-detail-copy-fail': copiedKey.value === copyKey && !copiedOk.value
                }}
                type="button"
                onClick={() => copyField(copyKey, options.copyText!)}
              >
                {copiedKey.value === copyKey ? (copiedOk.value ? '已复制 ✓' : '复制失败') : '复制'}
              </button>
            )}
          </span>
        </div>
      )
    }

    const renderToggle = (
      expanded: boolean,
      label: string,
      onClick: () => void
    ) => (
      <Button class="share-detail-toggle" type="text" onClick={onClick}>
        <span class={{ 'share-detail-toggle-chevron': true, 'share-detail-toggle-chevron-open': expanded }} />
        {label}
      </Button>
    )

    const renderTreeNodes = (node: FileTreeNode) => (
      <div class="share-detail-tree-node">
        <span class={{ 'share-detail-tree-name': true, 'share-detail-tree-name-dir': node.type === 'dir' }}>
          {node.name}
        </span>
        {node.type === 'file' && node.size != null && (
          <span class="share-detail-tree-size">{formatSize(node.size)}</span>
        )}
        {node.children && node.children.length > 0 && (
          <div class="share-detail-tree-children">
            {node.children.map((child, i) => (
              <div key={i}>{renderTreeNodes(child)}</div>
            ))}
          </div>
        )}
      </div>
    )

    return () => {
      const rating = formatRating(tmdb?.voteAverage)
      const fileCount = Number(fileTree?.fileCount)
      const treeStats = treeRoot
        ? [
            Number.isFinite(fileCount) ? `${fileCount} 个文件` : null,
            fileTree?.totalSize != null ? formatSize(fileTree.totalSize) : null,
            fileTree?.probedAt ? `探测于 ${formatTime(fileTree.probedAt)}` : null,
            fileTree?.truncated ? '内容过长已截断' : null
          ].filter(Boolean).join(' · ')
        : ''
      return (
        <div class="admin-share-detail">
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
              <div class="share-detail-header-top">
                <h3 class="share-detail-header-title">{detail.title || '未命名资源'}</h3>
                {rating && (
                  <div class="share-detail-rating">
                    <span class="share-detail-rating-number">{rating}</span>
                    <span class="share-detail-rating-max">/ 10</span>
                    <span class="share-detail-rating-meta">
                      {tmdb?.mediaType === 'tv' ? '剧集' : '电影'}
                      {tmdb?.year ? ` · ${tmdb.year}` : ''}
                    </span>
                  </div>
                )}
              </div>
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
              <div class="share-detail-check">
                <div class="share-detail-check-title">链接检测</div>
                <div class={`share-detail-verdict share-detail-verdict-${linkTone}`}>
                  {checked ? (
                    <>
                      <span class="share-detail-verdict-text">{verdict || '已检测（未记录判定原因）'}</span>
                      <span class="share-detail-verdict-time">检测于 {formatTime(detail.linkCheckedAt)}</span>
                    </>
                  ) : (
                    <span class="share-detail-verdict-text">该链接尚未检测，可在列表点击「检测」获取可用性结论</span>
                  )}
                </div>
                {renderField('网盘地址', detail.url || '—', { copyText: detail.url, empty: !detail.url })}
                {renderField('提取码', detail.extractCode || '—', {
                  copyText: detail.extractCode || undefined,
                  empty: !detail.extractCode
                })}
              </div>
            </div>
          </div>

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

          {treeRoot && (
            <section class="share-detail-section">
              <h4 class="share-detail-section-title">
                <span class="share-detail-section-title-text">资源树</span>
                <span class="share-detail-section-title-meta">{treeStats}</span>
              </h4>
              {treeExpanded.value ? (
                <div class="share-detail-tree">{renderTreeNodes(treeRoot)}</div>
              ) : null}
              {renderToggle(treeExpanded.value, treeExpanded.value ? '收起资源树' : '展开资源树', () => (treeExpanded.value = !treeExpanded.value))}
            </section>
          )}

          {tmdb && (
            <section class="share-detail-section">
              <h4 class="share-detail-section-title">影视信息</h4>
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
                    ref={overviewRef}
                    class={{
                      'share-detail-overview': true,
                      'share-detail-overview-expanded': overviewExpanded.value
                    }}
                  >
                    {tmdb.overview}
                  </p>
                  {(overviewExpanded.value || overviewClamped.value) &&
                    renderToggle(overviewExpanded.value, overviewExpanded.value ? '收起' : '展开全部', () => (overviewExpanded.value = !overviewExpanded.value))}
                </>
              )}
            </section>
          )}

          <section class="share-detail-section">
            {renderToggle(moreExpanded.value, moreExpanded.value ? '收起来源数据' : '更多来源数据', () => (moreExpanded.value = !moreExpanded.value))}
            {moreExpanded.value && (
              <div class="share-detail-more">
                {checkDetails.length > 0 && renderField('检测明细', checkDetails.join('；'))}
                {tmdb?.originalTitle && renderField('原始标题', tmdb.originalTitle)}
                {tmdb?.tmdbId && renderField(tmdb.source === 'bangumi' ? 'Bangumi ID' : 'TMDB ID', tmdb.tmdbId)}
                {tmdb && renderField('是否匹配', tmdb.notFound ? '未匹配' : '已匹配')}
                {detail.searchQuery && renderField('搜索关键词', detail.searchQuery)}
              </div>
            )}
          </section>
        </div>
      )
    }
  }
})
