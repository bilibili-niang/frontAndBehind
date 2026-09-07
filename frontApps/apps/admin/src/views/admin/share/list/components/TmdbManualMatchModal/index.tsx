/**
 * TmdbManualMatchModal - 手动匹配 TMDB 弹窗组件
 *
 * 功能：搜索 TMDB 影片/剧集，选择结果绑定到 Share 资源
 * 交互：搜索 → 选择 → 绑定/解绑
 */

import { defineComponent, ref, computed } from 'vue'
import { Button, Input, Select, Tag, message } from '@pkg/ui'
import {
  adminTmdbSearch,
  adminTmdbManualBind,
  adminTmdbUnbind,
  type TmdbSearchItem,
  type ShareItem
} from '@/api/share'
import './index.scss'

export default defineComponent({
  name: 'TmdbManualMatchModal',
  props: {
    share: { type: Object as () => ShareItem, required: true }
  },
  emits: ['success', 'close'],
  setup(props, { emit }) {
    const searchQuery = ref(props.share.title || '')
    const searchType = ref<'movie' | 'tv'>('movie')
    const searchResults = ref<TmdbSearchItem[]>([])
    const searching = ref(false)
    const selectedResult = ref<TmdbSearchItem | null>(null)
    const binding = ref(false)

    // 当前绑定状态
    const currentBind = computed(() => props.share.tmdbMeta)
    const isManualMatch = computed(() => props.share.tmdbMeta?.manualMatched)

    // 搜索 TMDB
    const handleSearch = async () => {
      if (!searchQuery.value.trim()) {
        message.warning('请输入搜索关键词')
        return
      }
      searching.value = true
      try {
        const res = await adminTmdbSearch({
          query: searchQuery.value.trim(),
          type: searchType.value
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
          tmdbId: selectedResult.value.tmdbId,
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
          <Input
            value={searchQuery.value}
            onUpdate:value={(val: string) => (searchQuery.value = val)}
            placeholder="请输入关键词"
            onPressEnter={handleSearch}
          />
          <Select
            value={searchType.value}
            onUpdate:value={(val: 'movie' | 'tv') => (searchType.value = val)}
            options={[
              { label: '电影', value: 'movie' },
              { label: '剧集', value: 'tv' }
            ]}
            style={{ width: 100 }}
          />
          <Button type="primary" loading={searching.value} onClick={handleSearch}>
            搜索
          </Button>
        </div>

        {/* 搜索结果列表 */}
        <div class="tmdb-manual-match-modal__results">
          {searchResults.value.map(item => (
            <div
              key={item.tmdbId}
              class={{
                'result-item': true,
                'result-item--selected': selectedResult.value?.tmdbId === item.tmdbId
              }}
              onClick={() => handleSelect(item)}
            >
              <div class="result-item__poster">
                {item.posterPath ? (
                  <img
                    src={`/api/share/tmdb-image/t/p/w200${item.posterPath}`}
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
                <div class="result-item__genres">
                  {item.genres.map(g => <Tag key={g}>{g}</Tag>)}
                </div>
                {item.overview && (
                  <div class="result-item__overview">{item.overview.slice(0, 100)}...</div>
                )}
                <Button
                  size="small"
                  type={selectedResult.value?.tmdbId === item.tmdbId ? 'primary' : 'default'}
                  onClick={(e: MouseEvent) => {
                    e.stopPropagation()
                    handleSelect(item)
                  }}
                >
                  {selectedResult.value?.tmdbId === item.tmdbId ? '已选择' : '选择此项'}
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
