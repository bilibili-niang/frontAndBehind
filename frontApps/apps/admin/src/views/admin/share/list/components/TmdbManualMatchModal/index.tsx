/**
 * TmdbManualMatchModal - 手动匹配影视信息弹窗组件（2026-09-09 泛化多来源）
 *
 * 功能：按来源（TMDB / Bangumi）搜索影视条目，选择结果绑定到 Share 资源
 * 交互：切换来源 → 搜索 → 选择 → 绑定/解绑
 */

import { defineComponent, ref, computed } from 'vue'
import { Button, Input, Select, Tag, message } from '@pkg/ui'
import { tmdbImageUrl } from '@pkg/utils'
import {
  adminTmdbSearch,
  adminTmdbManualBind,
  adminTmdbUnbind,
  type TmdbSearchItem,
  type TmdbMetaSource,
  type ShareItem
} from '@/api/share'
import './index.scss'

/** 来源切换选项（bangumi 忽略 movie/tv 类型筛选；anilist 类型映射 format 过滤） */
const SOURCE_OPTIONS = [
  { label: 'TMDB', value: 'tmdb' },
  { label: 'AniList', value: 'anilist' },
  { label: 'Bangumi', value: 'bangumi' }
]

/** 各来源搜索框提示文案 */
const SOURCE_PLACEHOLDERS: Record<TmdbMetaSource, string> = {
  tmdb: '请输入关键词',
  anilist: '罗马字/英文/日文名',
  bangumi: '动画/真人剧名称（中/日文均可）'
}

export default defineComponent({
  name: 'TmdbManualMatchModal',
  props: {
    share: { type: Object as () => ShareItem, required: true }
  },
  emits: ['success', 'close'],
  setup(props, { emit }) {
    const searchQuery = ref(props.share.title || '')
    const searchSource = ref<TmdbMetaSource>('tmdb')
    const searchType = ref<'movie' | 'tv'>('movie')
    const searchResults = ref<TmdbSearchItem[]>([])
    const searching = ref(false)
    const selectedResult = ref<TmdbSearchItem | null>(null)
    const binding = ref(false)

    // 当前绑定状态
    const currentBind = computed(() => props.share.tmdbMeta)
    const isManualMatch = computed(() => props.share.tmdbMeta?.manualMatched)
    const currentSourceLabel = computed(() => {
      const source = props.share.tmdbMeta?.source
      return source === 'bangumi' ? 'Bangumi' : source === 'anilist' ? 'AniList' : 'TMDB'
    })

    // 结果唯一键：来源 + 平台 ID（跨来源防 ID 撞选）
    const resultKeyOf = (item: TmdbSearchItem) => `${item.source}:${item.externalId}`
    const isSelected = (item: TmdbSearchItem) =>
      !!selectedResult.value && resultKeyOf(selectedResult.value) === resultKeyOf(item)

    // 搜索影视条目
    const handleSearch = async () => {
      if (!searchQuery.value.trim()) {
        message.warning('请输入搜索关键词')
        return
      }
      searching.value = true
      selectedResult.value = null
      try {
        const res = await adminTmdbSearch({
          query: searchQuery.value.trim(),
          type: searchType.value,
          source: searchSource.value
        })
        if (res?.isSuccess()) {
          searchResults.value = res.getData()?.results || []
          if (!searchResults.value.length) {
            message.info('未找到匹配结果')
          }
        }
      } catch {
        message.error('搜索失败')
      } finally {
        searching.value = false
      }
    }

    // 切换来源：清空结果与选中（不同来源结果不可比）
    const handleSourceChange = (val: TmdbMetaSource) => {
      searchSource.value = val
      searchResults.value = []
      selectedResult.value = null
    }

    // 选择结果
    const handleSelect = (item: TmdbSearchItem) => {
      selectedResult.value = item
    }

    // 确认绑定
    const handleBind = async () => {
      if (!selectedResult.value) {
        message.warning('请先选择一个结果')
        return
      }
      binding.value = true
      try {
        const res = await adminTmdbManualBind({
          shareId: props.share.id,
          source: selectedResult.value.source,
          externalId: selectedResult.value.externalId,
          mediaType: selectedResult.value.mediaType
        })
        if (res?.isSuccess()) {
          message.success('绑定成功')
          emit('success')
          emit('close')
        }
      } catch {
        message.error('绑定失败')
      } finally {
        binding.value = false
      }
    }

    // 解除绑定
    const handleUnbind = async () => {
      try {
        const res = await adminTmdbUnbind({ shareId: props.share.id })
        if (res?.isSuccess()) {
          message.success('已解除绑定')
          emit('success')
          emit('close')
        }
      } catch {
        message.error('解除绑定失败')
      }
    }

    return () => (
      <div class="tmdb-manual-match-modal">
        {/* 资源信息 */}
        <div class="tmdb-manual-match-modal__info">
          <span class="label">资源标题：</span>
          <span class="value">{props.share.title}</span>
        </div>

        {/* 当前绑定状态 */}
        {currentBind.value && (
          <div class="tmdb-manual-match-modal__current">
            <span class="label">当前绑定：</span>
            <Tag color={isManualMatch.value ? 'orange' : 'blue'}>
              {isManualMatch.value ? '手动匹配' : '自动匹配'}
            </Tag>
            <Tag>{currentSourceLabel.value}</Tag>
            <span class="value">
              {currentBind.value.title} ({currentBind.value.year || '未知年份'})
            </span>
            {isManualMatch.value && (
              <Button size="small" danger onClick={handleUnbind}>解除绑定</Button>
            )}
          </div>
        )}

        {/* 搜索区域 */}
        <div class="tmdb-manual-match-modal__search">
          <Select
            value={searchSource.value}
            onUpdate:value={handleSourceChange}
            options={SOURCE_OPTIONS}
            style={{ width: 110 }}
          />
          <Input
            value={searchQuery.value}
            onUpdate:value={(val: string) => (searchQuery.value = val)}
            placeholder={SOURCE_PLACEHOLDERS[searchSource.value]}
            onPressEnter={handleSearch}
          />
          {searchSource.value !== 'bangumi' && (
            <Select
              value={searchType.value}
              onUpdate:value={(val: 'movie' | 'tv') => (searchType.value = val)}
              options={[
                { label: '电影', value: 'movie' },
                { label: '剧集', value: 'tv' }
              ]}
              style={{ width: 100 }}
            />
          )}
          <Button type="primary" loading={searching.value} onClick={handleSearch}>
            搜索
          </Button>
        </div>

        {/* 搜索结果列表 */}
        <div class="tmdb-manual-match-modal__results">
          {searchResults.value.map(item => (
            <div
              key={resultKeyOf(item)}
              class={{
                'result-item': true,
                'result-item--selected': isSelected(item)
              }}
              onClick={() => handleSelect(item)}
            >
              <div class="result-item__poster">
                {item.posterPath ? (
                  <img
                    src={tmdbImageUrl(item.posterPath, 'w200') || undefined}
                    alt={item.title}
                  />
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
                    {item.genres.map(g => <Tag key={g}>{g}</Tag>)}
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
                    handleSelect(item)
                  }}
                >
                  {isSelected(item) ? '已选择' : '选择此项'}
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* 底部按钮 */}
        <div class="tmdb-manual-match-modal__footer">
          <Button onClick={() => emit('close')}>取消</Button>
          <Button
            type="primary"
            disabled={!selectedResult.value}
            loading={binding.value}
            onClick={handleBind}
          >
            确认绑定
          </Button>
        </div>
      </div>
    )
  }
})
