/**
 * MetaResultList - 影视搜索结果列表（手动匹配弹窗子组件）
 *
 * 渲染归一化搜索结果（海报/标题/年份/评分/类型/简介）+ 选中态，
 * 从 TmdbManualMatchModal 抽出复用（2026-09-12 全平台并行搜索改版）。
 * 2026-10-03 多选改版：selected 改数组，点击切换勾选，按选择顺序编号——
 * 序号 1 即主匹配（写资源主身份），其余按序挂附加作品边。
 */
import { defineComponent, type PropType } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button, Tag } from '@pkg/ui'
import { tmdbImageUrl } from '@pkg/utils'
import { KIND_TAG_LABEL } from '@/constants/share'
import type { TmdbSearchItem } from '@/api/share'
import './index.scss'

/** 结果唯一键：来源 + 平台 ID（跨来源防 ID 撞选） */
export const metaResultKeyOf = (item: TmdbSearchItem) => `${item.source}:${item.externalId}`

export default defineComponent({
  name: 'MetaResultList',
  props: {
    results: { type: Array as PropType<TmdbSearchItem[]>, required: true },
    selected: { type: Array as PropType<TmdbSearchItem[]>, required: true },
    loading: { type: Boolean, default: false },
    /** 来源搜索失败时的错误提示（优先于空态展示） */
    error: { type: String as PropType<string | null>, default: null }
  },
  emits: ['toggle'],
  setup(props, { emit }) {
    const { t } = useI18n()
    const orderOf = (item: TmdbSearchItem) =>
      props.selected.findIndex(s => metaResultKeyOf(s) === metaResultKeyOf(item)) + 1

    return () => (
      <div class="meta-result-list">
        {props.loading && <div class="meta-result-list__hint">{t('shareAdmin.matchModal.searching')}</div>}
        {!props.loading && props.error && (
          <div class="meta-result-list__hint meta-result-list__hint--error">{props.error}</div>
        )}
        {!props.loading && !props.error && props.results.length === 0 && (
          <div class="meta-result-list__hint">{t('shareAdmin.matchModal.sourceEmpty')}</div>
        )}
        {props.results.map(item => {
          const order = orderOf(item)
          return (
            <div
              key={metaResultKeyOf(item)}
              class={{
                'result-item': true,
                'result-item--selected': order > 0
              }}
              onClick={() => emit('toggle', item)}
            >
              <div class="result-item__poster">
                {item.posterPath ? (
                  <img src={tmdbImageUrl(item.posterPath, 'w200') || undefined} alt={item.title} />
                ) : (
                  <div class="result-item__poster-empty">{t('shareAdmin.matchModal.noPoster')}</div>
                )}
                {order > 0 && (
                  <span
                    class={{
                      'result-item__order': true,
                      'result-item__order--primary': order === 1
                    }}
                    title={order === 1 ? t('shareAdmin.matchModal.primaryTooltip') : t('shareAdmin.matchModal.extraTooltip', { n: order })}
                  >
                    {order === 1 ? t('shareAdmin.matchModal.primaryShort') : order}
                  </span>
                )}
              </div>
              <div class="result-item__info">
                <div class="result-item__title">
                  <span class="result-item__mediatype">
                    {KIND_TAG_LABEL[item.mediaType]?.label ?? item.mediaType}
                  </span>
                  {item.title}
                  {item.year && <span class="result-item__year">({item.year})</span>}
                  {item.voteAverage && (
                    <span class="result-item__rating">⭐ {item.voteAverage.toFixed(1)}</span>
                  )}
                </div>
                {item.originalTitle && (
                  <div class="result-item__original">{item.originalTitle}</div>
                )}
                {item.genres.length > 0 && (
                  <div class="result-item__genres">
                    {item.genres.map(g => (
                      <Tag key={g}>{g}</Tag>
                    ))}
                  </div>
                )}
                {item.overview && (
                  <div class="result-item__overview">{item.overview.slice(0, 100)}...</div>
                )}
                <Button
                  size="small"
                  type={order > 0 ? 'primary' : 'default'}
                  onClick={(e: MouseEvent) => {
                    e.stopPropagation()
                    emit('toggle', item)
                  }}
                >
                  {order > 0 ? t('shareAdmin.matchModal.selectedNth', { n: order }) : t('shareAdmin.matchModal.selectThis')}
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    )
  }
})
