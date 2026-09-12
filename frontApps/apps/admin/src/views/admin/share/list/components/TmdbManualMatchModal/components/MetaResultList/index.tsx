/**
 * MetaResultList - 影视搜索结果列表（手动匹配弹窗子组件）
 *
 * 渲染归一化搜索结果（海报/标题/年份/评分/类型/简介）+ 选中态，
 * 从 TmdbManualMatchModal 抽出复用（2026-09-12 全平台并行搜索改版）。
 */
import { defineComponent, type PropType } from 'vue'
import { Button, Tag } from '@pkg/ui'
import { tmdbImageUrl } from '@pkg/utils'
import type { TmdbSearchItem } from '@/api/share'
import './index.scss'

/** 结果唯一键：来源 + 平台 ID（跨来源防 ID 撞选） */
export const metaResultKeyOf = (item: TmdbSearchItem) => `${item.source}:${item.externalId}`

export default defineComponent({
  name: 'MetaResultList',
  props: {
    results: { type: Array as PropType<TmdbSearchItem[]>, required: true },
    selected: { type: Object as PropType<TmdbSearchItem | null>, default: null },
    loading: { type: Boolean, default: false },
    /** 来源搜索失败时的错误提示（优先于空态展示） */
    error: { type: String as PropType<string | null>, default: null }
  },
  emits: ['select'],
  setup(props, { emit }) {
    const isSelected = (item: TmdbSearchItem) =>
      !!props.selected && metaResultKeyOf(props.selected) === metaResultKeyOf(item)

    return () => (
      <div class="meta-result-list">
        {props.loading && <div class="meta-result-list__hint">搜索中…</div>}
        {!props.loading && props.error && (
          <div class="meta-result-list__hint meta-result-list__hint--error">{props.error}</div>
        )}
        {!props.loading && !props.error && props.results.length === 0 && (
          <div class="meta-result-list__hint">该来源未找到匹配结果</div>
        )}
        {props.results.map(item => (
          <div
            key={metaResultKeyOf(item)}
            class={{
              'result-item': true,
              'result-item--selected': isSelected(item)
            }}
            onClick={() => emit('select', item)}
          >
            <div class="result-item__poster">
              {item.posterPath ? (
                <img src={tmdbImageUrl(item.posterPath, 'w200') || undefined} alt={item.title} />
              ) : (
                <div class="result-item__poster-empty">暂无海报</div>
              )}
            </div>
            <div class="result-item__info">
              <div class="result-item__title">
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
                type={isSelected(item) ? 'primary' : 'default'}
                onClick={(e: MouseEvent) => {
                  e.stopPropagation()
                  emit('select', item)
                }}
              >
                {isSelected(item) ? '已选择' : '选择此项'}
              </Button>
            </div>
          </div>
        ))}
      </div>
    )
  }
})
