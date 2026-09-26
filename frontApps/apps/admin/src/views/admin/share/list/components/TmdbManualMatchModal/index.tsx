/**
 * TmdbManualMatchModal - 手动匹配影视信息弹窗组件
 *
 * 2026-09-09 泛化多来源（TMDB / AniList / Bangumi）
 * 2026-09-12 改版：
 *   1. 搜索不再指定来源/类型——点击搜索全平台并行（meta-search-all），来源以 Tag 区分，
 *      有结果的来源 Tag 右上角红点，点击 Tag 切换查看该来源结果；
 *   2. 新增「自定义信息」模式——管理员手工填写元数据直接绑定（meta-custom-bind，source=custom），
 *      不依赖外部平台搜索结果。
 * 复用说明：本弹窗被 ShareResourceActions（C 端详情页等）与后台列表操作列共同复用，
 * 改动只在弹窗内部，宿主无感知。
 */

import { TMDB_SOURCE_LABEL } from '@/constants/share'
import { defineComponent, ref, computed } from 'vue'
import { Badge, Button, Input, InputNumber, message, Segmented, Switch, Tag } from '@pkg/ui'
import {
  adminTmdbSearchAll,
  adminTmdbCustomBind,
  adminTmdbManualBind,
  adminTmdbUnbind,
  type MetaSearchAllResult,
  type SearchableMetaSource,
  type TmdbSearchItem,
  type ShareItem
} from '@/api/share'
import MetaResultList from './components/MetaResultList'
import './index.scss'

/** 可搜索来源（与 meta-search-all 返回键一致；custom 仅自定义绑定，不参与搜索），标签从 TMDB_SOURCE_LABEL 派生 */
const SOURCE_OPTIONS: { label: string; value: SearchableMetaSource }[] = (
  ['tmdb', 'anilist', 'bangumi', 'game', 'googlebooks'] as SearchableMetaSource[]
).map(value => ({ value, label: TMDB_SOURCE_LABEL[value] ?? value }))

type MatchMode = 'search' | 'custom'

export default defineComponent({
  name: 'TmdbManualMatchModal',
  props: {
    share: { type: Object as () => ShareItem, required: true }
  },
  emits: ['success', 'close'],
  setup(props, { emit }) {
    const mode = ref<MatchMode>('search')

    // ---- 当前绑定状态 ----
    const currentBind = computed(() => props.share.tmdbMeta)
    // 手动匹配标记以列为准（tmdbMeta.manualMatched 已停写，2026-09-16 统一）
    const isManualMatch = computed(() => props.share.manualMatch)
    const currentSourceLabel = computed(() => TMDB_SOURCE_LABEL[props.share.tmdbMeta?.source ?? 'tmdb'] ?? 'TMDB')

    // ---- 搜索模式：全平台并行搜索 ----
    const searchQuery = ref(props.share.title || '')
    const searching = ref(false)
    const allResult = ref<MetaSearchAllResult | null>(null)
    const activeSource = ref<SearchableMetaSource>('tmdb')
    const selectedResult = ref<TmdbSearchItem | null>(null)
    const binding = ref(false)
    // 0926 误配治理：绑定后连带移除其它作品的识别关联（跨媒介误配场景；合集资源关闭）
    const purgeForeignWorks = ref(true)

    const hasResultOf = (source: SearchableMetaSource) =>
      !!allResult.value?.sources[source]?.results.length

    const handleSearch = async () => {
      if (!searchQuery.value.trim()) {
        message.warning('请输入搜索关键词')
        return
      }
      searching.value = true
      selectedResult.value = null
      try {
        const res = await adminTmdbSearchAll({ query: searchQuery.value.trim() })
        if (res?.isSuccess()) {
          allResult.value = res.getData() ?? null
          // 自动切到第一个有结果的来源（顺序 TMDB → AniList → Bangumi）
          const firstHit = SOURCE_OPTIONS.find(opt => hasResultOf(opt.value))
          activeSource.value = firstHit?.value ?? 'tmdb'
          if (allResult.value && !firstHit) {
            message.info('全部平台均未找到匹配结果')
          }
        }
      } catch {
        message.error('搜索失败')
      } finally {
        searching.value = false
      }
    }

    // 切换查看来源：清空选中（不同来源结果不可比）
    const handleSourceTagClick = (source: SearchableMetaSource) => {
      activeSource.value = source
      selectedResult.value = null
    }

    const handleSelect = (item: TmdbSearchItem) => {
      selectedResult.value = item
    }

    // 确认绑定搜索选中项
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
          mediaType: selectedResult.value.mediaType,
          purgeForeignWorks: purgeForeignWorks.value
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

    // ---- 自定义模式：手工填写元数据直接绑定 ----
    const customForm = ref({
      title: props.share.title || '',
      mediaType: 'movie' as 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other',
      originalTitle: '',
      year: null as number | null,
      posterUrl: '',
      voteAverage: null as number | null,
      genres: '',
      overview: ''
    })
    const customBinding = ref(false)

    const validateCustom = (): string | null => {
      if (!customForm.value.title.trim()) return '请填写影片标题'
      if (
        customForm.value.posterUrl.trim() &&
        !/^https?:\/\//i.test(customForm.value.posterUrl.trim())
      ) {
        return '海报地址必须为 http(s) 开头的完整 URL'
      }
      if (customForm.value.year != null && !Number.isInteger(Number(customForm.value.year))) {
        return '年份必须为整数'
      }
      if (customForm.value.voteAverage != null) {
        const v = Number(customForm.value.voteAverage)
        if (Number.isNaN(v) || v < 0 || v > 10) return '评分范围为 0-10'
      }
      return null
    }

    const handleCustomBind = async () => {
      const error = validateCustom()
      if (error) {
        message.warning(error)
        return
      }
      customBinding.value = true
      try {
        const res = await adminTmdbCustomBind({
          shareId: props.share.id,
          title: customForm.value.title.trim(),
          mediaType: customForm.value.mediaType,
          originalTitle: customForm.value.originalTitle.trim() || null,
          year: customForm.value.year != null ? Number(customForm.value.year) : null,
          posterPath: customForm.value.posterUrl.trim() || null,
          overview: customForm.value.overview.trim() || null,
          voteAverage:
            customForm.value.voteAverage != null ? Number(customForm.value.voteAverage) : null,
          genres: customForm.value.genres
            .split(/[,，、]/)
            .map(s => s.trim())
            .filter(Boolean),
          purgeForeignWorks: purgeForeignWorks.value
        })
        if (res?.isSuccess()) {
          message.success('自定义匹配成功')
          emit('success')
          emit('close')
        }
      } catch {
        message.error('自定义匹配失败')
      } finally {
        customBinding.value = false
      }
    }

    // ---- 解除绑定 ----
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
            <Tag color={isManualMatch.value ? 'primary' : undefined}>
              {isManualMatch.value ? '手动匹配' : '自动匹配'}
            </Tag>
            <Tag>{currentSourceLabel.value}</Tag>
            <span class="value">
              {currentBind.value.title} ({currentBind.value.year || '未知年份'})
            </span>
            {isManualMatch.value && (
              <Button size="small" danger onClick={handleUnbind}>
                解除绑定
              </Button>
            )}
          </div>
        )}

        {/* 模式切换：搜索匹配 / 自定义信息 */}
        <div class="tmdb-manual-match-modal__mode">
          <Segmented
            value={mode.value}
            onUpdate:value={(val: MatchMode) => (mode.value = val)}
            options={[
              { label: '搜索匹配', value: 'search' },
              { label: '自定义信息', value: 'custom' }
            ]}
          />
        </div>

        {mode.value === 'search' ? (
          <>
            {/* 搜索区域：一次搜全部平台，来源以 Tag 区分 */}
            <div class="tmdb-manual-match-modal__search">
              <Input
                value={searchQuery.value}
                onUpdate:value={(val: string) => (searchQuery.value = val)}
                placeholder="输入影视名称，全平台同时搜索"
                onPressEnter={handleSearch}
              />
              <Button type="primary" loading={searching.value} onClick={handleSearch}>
                搜索
              </Button>
            </div>

            {/* 来源 Tag 行：有结果的来源展示红点，点击切换查看 */}
            {allResult.value && (
              <div class="tmdb-manual-match-modal__source-tags">
                {SOURCE_OPTIONS.map(opt => {
                  const outcome = allResult.value?.sources[opt.value]
                  const failed = outcome && !outcome.ok
                  return (
                    <Badge
                      key={opt.value}
                      dot={hasResultOf(opt.value)}
                      offset={[-4, 0]}
                      class="tmdb-manual-match-modal__source-badge"
                    >
                      <Tag
                        color={activeSource.value === opt.value ? 'primary' : undefined}
                        style={{ cursor: 'pointer' }}
                        title={failed ? outcome!.error || '该来源搜索失败' : undefined}
                        onClick={() => handleSourceTagClick(opt.value)}
                      >
                        {opt.label}
                        {failed ? '（失败）' : ''}
                      </Tag>
                    </Badge>
                  )
                })}
              </div>
            )}

            {/* 搜索结果列表（当前来源） */}
            <MetaResultList
              results={allResult.value?.sources[activeSource.value]?.results ?? []}
              selected={selectedResult.value}
              loading={searching.value}
              error={allResult.value?.sources[activeSource.value]?.error ?? null}
              onSelect={handleSelect}
            />
          </>
        ) : (
          /* 自定义信息表单 */
          <div class="tmdb-manual-match-modal__custom-form">
            <div class="form-row">
              <label class="form-row__label">影片标题 *</label>
              <Input
                value={customForm.value.title}
                onUpdate:value={(val: string) => (customForm.value.title = val)}
                placeholder="必填，展示给用户的中文名称"
              />
            </div>
            <div class="form-row">
              <label class="form-row__label">类型</label>
              <Segmented
                value={customForm.value.mediaType}
                onUpdate:value={(val: 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other') => (customForm.value.mediaType = val)}
                options={[
                  { label: '电影', value: 'movie' },
                  { label: '剧集', value: 'tv' },
                  { label: '游戏', value: 'game' },
                  { label: '书籍', value: 'book' },
                  { label: '漫画', value: 'comic' },
                  { label: '软件', value: 'software' },
                  { label: '课程', value: 'course' },
                  { label: '音乐', value: 'music' },
                  { label: '其他', value: 'other' }
                ]}
              />
            </div>
            <div class="form-row">
              <label class="form-row__label">原名</label>
              <Input
                value={customForm.value.originalTitle}
                onUpdate:value={(val: string) => (customForm.value.originalTitle = val)}
                placeholder="选填，外文原名/日文名"
              />
            </div>
            <div class="form-row form-row--inline">
              <div class="form-field">
                <label class="form-row__label">年份</label>
                <InputNumber
                  value={customForm.value.year}
                  onUpdate:value={(val: number | null) => (customForm.value.year = val)}
                  min={1900}
                  max={2999}
                  precision={0}
                  placeholder="如 2024"
                  style={{ width: '100%' }}
                />
              </div>
              <div class="form-field">
                <label class="form-row__label">评分（0-10）</label>
                <InputNumber
                  value={customForm.value.voteAverage}
                  onUpdate:value={(val: number | null) => (customForm.value.voteAverage = val)}
                  min={0}
                  max={10}
                  step={0.1}
                  placeholder="如 8.5"
                  style={{ width: '100%' }}
                />
              </div>
            </div>
            <div class="form-row">
              <label class="form-row__label">海报地址</label>
              <Input
                value={customForm.value.posterUrl}
                onUpdate:value={(val: string) => (customForm.value.posterUrl = val)}
                placeholder="选填，http(s) 完整图片 URL"
              />
            </div>
            <div class="form-row">
              <label class="form-row__label">类型标签</label>
              <Input
                value={customForm.value.genres}
                onUpdate:value={(val: string) => (customForm.value.genres = val)}
                placeholder="选填，逗号分隔，如：科幻, 冒险"
              />
            </div>
            <div class="form-row">
              <label class="form-row__label">简介</label>
              <Input
                type="textarea"
                value={customForm.value.overview}
                onUpdate:value={(val: string) => (customForm.value.overview = val)}
                placeholder="选填，剧情简介"
                rows={3}
              />
            </div>
          </div>
        )}

        {/* 绑定后清理误配关联（0926）：默认开启，合集资源关闭以保留多作品挂接 */}
        <div class="tmdb-manual-match-modal__purge">
          <div class="tmdb-manual-match-modal__purge-text">
            <span class="tmdb-manual-match-modal__purge-label">移除其它作品的识别关联</span>
            <span class="tmdb-manual-match-modal__purge-hint">判定为误配时开启；合集资源请关闭以保留多作品挂接</span>
          </div>
          <Switch
            checked={purgeForeignWorks.value}
            onChange={(v: any) => (purgeForeignWorks.value = v === true)}
          />
        </div>

        {/* 底部按钮 */}
        <div class="tmdb-manual-match-modal__footer">
          <Button onClick={() => emit('close')}>取消</Button>
          {mode.value === 'search' ? (
            <Button
              type="primary"
              disabled={!selectedResult.value}
              loading={binding.value}
              onClick={handleBind}
            >
              确认绑定
            </Button>
          ) : (
            <Button
              type="primary"
              disabled={!customForm.value.title.trim()}
              loading={customBinding.value}
              onClick={handleCustomBind}
            >
              保存并绑定
            </Button>
          )}
        </div>
      </div>
    )
  }
})
