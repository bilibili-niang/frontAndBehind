/**
 * TmdbManualMatchModal - 手动匹配影视信息弹窗组件
 *
 * 2026-09-09 泛化多来源（TMDB / AniList / Bangumi）
 * 2026-09-12 改版：搜索全平台并行（meta-search-all），来源以 Tag 区分；
 *   新增「自定义信息」模式（meta-custom-bind，source=custom）。
 * 2026-10-03 改版：
 *   1. 新增「当前匹配」区块——弹窗打开时经管理端详情接口拉取资源当前挂载的全部
 *      作品条目边（adminDetail.shareItems），主绑定/手动添加/识别证据分型展示，
 *      主绑定可解除、其它边可单条移除，操作后原地刷新（宿主只刷新数据不关弹窗）；
 *   2. 搜索匹配改多选——按选择顺序编号，序号 1 = 主匹配（写资源主身份），
 *      其余选中项挂手动断言边（evidence.manual=true），合集资源一次绑全；
 *   3. 移除「资源标题」展示与搜索预填——资源标题常与内容无关（标题党），不作为匹配暗示。
 * 2026-10-13 改版：弹窗放大（96vw/92vh 定高，两栏 flex 吃满剩余空间）；
 *   当前匹配支持多选批量移除——非主绑定边带勾选框，头部全选（半选态）+「移除所选」，
 *   主绑定不进批量（语义仍是单独的解除绑定）。
 * 复用说明：本弹窗被 ShareResourceActions（C 端详情页等）与后台列表操作列共同复用，
 * 改动只在弹窗内部，宿主无感知。
 */

import { defineComponent, ref, computed, onMounted, watch, nextTick } from 'vue'
import { Badge, Button, Checkbox, Input, InputNumber, message, Segmented, Spin, Switch, Tag } from '@pkg/ui'
import { FileTree } from '@pkg/core'
import {
  adminTmdbSearchAll,
  adminTmdbCustomBind,
  adminTmdbManualBind,
  adminTmdbUnbind,
  adminSetPrimaryItem,
  adminGetShareDetail,
  adminDeleteShareItemEdge,
  type MetaSearchAllResult,
  type SearchableMetaSource,
  type TmdbSearchItem,
  type ShareItem,
  type ShareItemEdge
} from '@/api/share'
import {
  KIND_TAG_LABEL,
  ITEM_EXTERNAL_SOURCE_TAG_LABEL,
  ITEM_MATCH_STATUS_TAG_LABEL,
  META_SOURCE_OPTIONS
} from '@/constants/share'
import { tmdbImageUrl } from '@pkg/utils'
import MetaResultList from './components/MetaResultList'
import './index.scss'

/** 可搜索来源 Tab（2026-10-09 抽离到 constants/share META_SOURCE_OPTIONS——
 *  取值域/顺序跟随 @pkg/config META_SOURCES 真源，label 带内容类型说明） */
const SOURCE_OPTIONS = META_SOURCE_OPTIONS

/**
 * 关键布局骨架（2026-10-13）：随组件模块直注 <style>，与 TSX 同源分发。
 * 背景：用户环境出现 vite 样式模块 HMR 半更新（组件代码新、scss 旧），
 * scss 定高链不生效导致弹窗退化内容高、溢出视口（打开时高度闪烁）。
 * 骨架样式内嵌在组件模块里保证与功能代码同新鲜度；纯视觉样式仍在 index.scss。
 * ⚠️ 改定高/弹性链数值请只改这里（scss 里已不再有这条链）。
 */
const LAYOUT_CRITICAL_CSS = `
.tmdb-manual-match-modal-wrapper { max-height: 96vh; max-height: 96dvh; display: flex; flex-direction: column; }
.tmdb-manual-match-modal-wrapper .ice-modal-wrap { flex: 1; min-height: 0; }
.tmdb-manual-match-modal-wrapper .ice-modal {
  height: min(88vh, 960px);
  height: min(88dvh, 960px);
  max-height: 88vh;
  max-height: 88dvh;
  display: flex;
  flex-direction: column;
}
.tmdb-manual-match-modal-wrapper .ice-modal-content { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.tmdb-manual-match-modal-wrapper .ice-modal-body { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; scrollbar-gutter: stable; }
`
if (!document.getElementById('tmdb-manual-match-critical-css')) {
  const styleTag = document.createElement('style')
  styleTag.id = 'tmdb-manual-match-critical-css'
  styleTag.textContent = LAYOUT_CRITICAL_CSS
  document.head.appendChild(styleTag)
}

type MatchMode = 'search' | 'custom'

export default defineComponent({
  name: 'TmdbManualMatchModal',
  props: {
    share: { type: Object as () => ShareItem, required: true }
  },
  emits: ['success', 'close'],
  setup(props, { emit }) {
    const mode = ref<MatchMode>('search')

    // ---- 当前匹配：管理端详情（tmdbMeta / manualMatch / shareItems 边列表），打开时拉取 ----
    const detail = ref<ShareItem | null>(null)
    const detailLoading = ref(false)
    const detailError = ref(false)

    const loadDetail = async () => {
      detailLoading.value = true
      detailError.value = false
      try {
        const res = await adminGetShareDetail(props.share.id)
        if (res?.isSuccess()) {
          detail.value = res.getData()
        } else {
          detailError.value = true
        }
      } catch {
        detailError.value = true
      } finally {
        detailLoading.value = false
      }
    }
    onMounted(() => {
      void loadDetail()
    })

    const isManualMatch = computed(() => detail.value?.manualMatch === true)
    /** 当前挂载的全部作品边，主绑定条目排最前 */
    const currentEdges = computed<ShareItemEdge[]>(() => {
      const edges = detail.value?.shareItems ?? []
      return [...edges].sort((a, b) => Number(!a.isPrimary) - Number(!b.isPrimary))
    })
    /** 任意变更（绑定/解绑/移除边）后：弹窗内原地刷新 + 通知宿主刷新 */
    const refreshAfterChange = async () => {
      await loadDetail()
      emit('success')
    }

    const kindLabelOf = (edge: ShareItemEdge) => KIND_TAG_LABEL[edge.kind]?.label ?? edge.kind
    const seasonLabelOf = (edge: ShareItemEdge) =>
      edge.seasonNumber > 0 ? ` 第${edge.seasonNumber}季` : ''
    const sourceLabelOf = (edge: ShareItemEdge) =>
      ITEM_EXTERNAL_SOURCE_TAG_LABEL[edge.externalSource]?.label ?? edge.externalSource
    /** 边分型：isPrimary=主绑定条目（tmdbMeta 指向，可能带识别证据）；manual=手动断言边；其余=AI 识别证据边 */
    const edgeTypeOf = (edge: ShareItemEdge) => {
      if (edge.isPrimary) return 'primary' as const
      if (edge.evidence?.manual === true) return 'manual' as const
      return 'evidence' as const
    }

    // ---- 资源文件树（右栏匹配依据）：复用 adminDetail 返回的 fileTree，零新增请求 ----
    const treeRef = ref<any>(null)
    const treeData = computed(() => detail.value?.fileTree?.tree ?? null)
    const treeTruncated = computed(() => detail.value?.fileTree?.truncated === true)
    // FileTree 默认全展开，侧栏场景挂载后收起，管理员按需展开
    watch(treeData, async () => {
      await nextTick()
      treeRef.value?.collapseAll?.()
    })

    // ---- 解除主绑定（清除 tmdbMeta + manualMatch + 主绑定镜像边） ----
    const unbinding = ref(false)
    const handleUnbind = async () => {
      unbinding.value = true
      try {
        const res = await adminTmdbUnbind({ shareId: props.share.id })
        if (res?.isSuccess()) {
          message.success('已解除绑定')
          await refreshAfterChange()
        }
      } catch {
        message.error('解除绑定失败')
      } finally {
        unbinding.value = false
      }
    }

    // ---- 移除单条作品边（条目管理同款接口；条目因此无边时后端连带删除） ----
    const removingEdgeId = ref('')
    const handleRemoveEdge = async (edge: ShareItemEdge) => {
      removingEdgeId.value = edge.id
      try {
        const res = await adminDeleteShareItemEdge(edge.id, props.share.id)
        if (res?.isSuccess()) {
          message.success('已移除该作品关联')
          selectedEdgeIds.value = selectedEdgeIds.value.filter(id => id !== edge.id)
          await refreshAfterChange()
        }
      } catch {
        message.error('移除关联失败')
      } finally {
        removingEdgeId.value = ''
      }
    }

    // ---- 当前匹配多选批量移除：勾选非主绑定边 → 一并移除（主绑定仍走单独的解除绑定） ----
    const selectedEdgeIds = ref<string[]>([])
    /** 可勾选集合 = 非主绑定边（主绑定语义是"解除绑定"清主身份，不进批量删边） */
    const selectableEdges = computed(() =>
      currentEdges.value.filter(edge => edgeTypeOf(edge) !== 'primary')
    )
    const allSelected = computed(
      () =>
        selectableEdges.value.length > 0 &&
        selectableEdges.value.every(edge => selectedEdgeIds.value.includes(edge.id))
    )
    const someSelected = computed(() =>
      selectableEdges.value.some(edge => selectedEdgeIds.value.includes(edge.id))
    )
    const toggleEdgeSelect = (edge: ShareItemEdge, checked: boolean) => {
      if (checked) selectedEdgeIds.value.push(edge.id)
      else selectedEdgeIds.value = selectedEdgeIds.value.filter(id => id !== edge.id)
    }
    const toggleSelectAll = (checked: boolean) => {
      selectedEdgeIds.value = checked ? selectableEdges.value.map(edge => edge.id) : []
    }
    const batchRemoving = ref(false)
    const handleBatchRemove = async () => {
      batchRemoving.value = true
      try {
        let removed = 0
        for (const id of selectedEdgeIds.value) {
          const res = await adminDeleteShareItemEdge(id, props.share.id)
          if (res?.isSuccess()) removed++
        }
        message.success(`已移除 ${removed} 项作品关联`)
        selectedEdgeIds.value = []
        await refreshAfterChange()
      } catch {
        message.error('批量移除失败')
      } finally {
        batchRemoving.value = false
      }
    }

    // ---- 设为主绑定：把已挂载条目断言为资源主身份（标题跟随该作品，不动其它边） ----
    /** 契约边界：custom 条目或有外部平台 ID 且 kind 为影视四枚举的条目才可设主绑定 */
    const canSetPrimary = (edge: ShareItemEdge) => {
      if (edge.externalSource === 'custom') return true
      return (
        !!edge.externalId &&
        edge.externalSource !== 'none' &&
        ['movie', 'tv', 'game', 'book'].includes(edge.kind)
      )
    }
    const settingPrimaryId = ref('')
    const handleSetPrimary = async (edge: ShareItemEdge) => {
      settingPrimaryId.value = edge.id
      try {
        const res = await adminSetPrimaryItem({ shareId: props.share.id, itemId: edge.id })
        if (res?.isSuccess()) {
          message.success(`已将「${edge.title}」设为主绑定`)
          await refreshAfterChange()
        }
      } catch {
        message.error('设置主绑定失败')
      } finally {
        settingPrimaryId.value = ''
      }
    }

    // ---- 搜索模式：全平台并行搜索 + 多选 ----
    const searchQuery = ref('')
    const searching = ref(false)
    const allResult = ref<MetaSearchAllResult | null>(null)
    const activeSource = ref<SearchableMetaSource>('tmdb')
    /** 多选集合（保序）：序号 1 = 主匹配，其余挂附加作品边 */
    const selectedResults = ref<TmdbSearchItem[]>([])
    const binding = ref(false)
    // 0926 误配治理：绑定后移除选中集合之外的关联边（跨媒介误配场景；合集资源关闭）
    const purgeForeignWorks = ref(true)

    const hasResultOf = (source: SearchableMetaSource) =>
      !!allResult.value?.sources[source]?.results.length

    const handleSearch = async () => {
      if (!searchQuery.value.trim()) {
        message.warning('请输入搜索关键词')
        return
      }
      searching.value = true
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

    // 切换查看来源：保留已选集合（可跨来源组合选中）
    const handleSourceTagClick = (source: SearchableMetaSource) => {
      activeSource.value = source
    }

    const handleToggle = (item: TmdbSearchItem) => {
      const key = `${item.source}:${item.externalId}`
      const index = selectedResults.value.findIndex(
        s => `${s.source}:${s.externalId}` === key
      )
      if (index > -1) selectedResults.value.splice(index, 1)
      else selectedResults.value.push(item)
    }

    // 确认绑定选中集合（首位=主匹配，其余=附加作品边）
    const handleBind = async () => {
      if (!selectedResults.value.length) {
        message.warning('请先选择至少一个结果')
        return
      }
      binding.value = true
      try {
        const res = await adminTmdbManualBind({
          shareId: props.share.id,
          items: selectedResults.value.map(item => ({
            source: item.source,
            externalId: item.externalId,
            mediaType: item.mediaType
          })),
          purgeForeignWorks: purgeForeignWorks.value
        })
        if (res?.isSuccess()) {
          message.success(
            selectedResults.value.length > 1
              ? `已绑定 ${selectedResults.value.length} 项`
              : '绑定成功'
          )
          selectedResults.value = []
          await refreshAfterChange()
        }
      } catch {
        message.error('绑定失败')
      } finally {
        binding.value = false
      }
    }

    // ---- 自定义模式：手工填写元数据直接绑定 ----
    const customForm = ref({
      title: '',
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
          await refreshAfterChange()
        }
      } catch {
        message.error('自定义匹配失败')
      } finally {
        customBinding.value = false
      }
    }

    return () => (
      <div class="tmdb-manual-match-modal">
        <div class="tmdb-manual-match-modal__body">
          <div class="tmdb-manual-match-modal__main">
        {/* 当前匹配：资源挂载的全部作品边（主绑定镜像边在前），可解除/移除 */}
        <div class="tmdb-manual-match-modal__current">
          <div class="tmdb-manual-match-modal__current-head">
            <span class="tmdb-manual-match-modal__current-title">当前匹配</span>
            {!detailLoading.value && !detailError.value && (
              <span class="tmdb-manual-match-modal__current-count">
                {currentEdges.value.length} 项
              </span>
            )}
            {selectableEdges.value.length > 0 && (
              <div class="tmdb-manual-match-modal__current-batch">
                <Checkbox
                  checked={allSelected.value}
                  indeterminate={!allSelected.value && someSelected.value}
                  onChange={(e: { target: { checked: boolean } }) => toggleSelectAll(e.target.checked)}
                >
                  全选
                </Checkbox>
                {selectedEdgeIds.value.length > 0 && (
                  <Button size="small" danger loading={batchRemoving.value} onClick={handleBatchRemove}>
                    移除所选 ({selectedEdgeIds.value.length})
                  </Button>
                )}
              </div>
            )}
          </div>
          {detailLoading.value ? (
            <div class="tmdb-manual-match-modal__current-state">
              <Spin />
            </div>
          ) : detailError.value ? (
            <div class="tmdb-manual-match-modal__current-state">
              <span>当前匹配加载失败</span>
              <Button size="small" onClick={() => void loadDetail()}>
                重试
              </Button>
            </div>
          ) : currentEdges.value.length === 0 ? (
            <div class="tmdb-manual-match-modal__current-state">该资源尚未匹配任何作品</div>
          ) : (
            <div class="tmdb-manual-match-modal__edge-list">
              {currentEdges.value.map(edge => {
                const edgeType = edgeTypeOf(edge)
                const evidencePaths = edge.evidence?.paths ?? []
                const metaParts = [
                  `${kindLabelOf(edge)}${seasonLabelOf(edge)}`,
                  sourceLabelOf(edge),
                  ...(edgeType === 'primary' ? [isManualMatch.value ? '手动匹配' : '自动匹配'] : []),
                  ...(evidencePaths.length > 0 ? [`证据 ${evidencePaths.length} 处`] : [])
                ]
                return (
                  <div
                    key={edge.id}
                    class={{
                      'tmdb-manual-match-modal__edge': true,
                      'tmdb-manual-match-modal__edge--primary': edgeType === 'primary'
                    }}
                  >
                    {edgeType !== 'primary' && (
                      <Checkbox
                        class="tmdb-manual-match-modal__edge-check"
                        checked={selectedEdgeIds.value.includes(edge.id)}
                        onChange={(e: { target: { checked: boolean } }) =>
                          toggleEdgeSelect(edge, e.target.checked === true)
                        }
                      />
                    )}
                    <div class="tmdb-manual-match-modal__edge-poster">
                      {edge.posterPath ? (
                        <img src={tmdbImageUrl(edge.posterPath, 'w200') || undefined} alt={edge.title} />
                      ) : (
                        <span class="tmdb-manual-match-modal__edge-poster-empty">暂无海报</span>
                      )}
                    </div>
                    <div class="tmdb-manual-match-modal__edge-info">
                      <div class="tmdb-manual-match-modal__edge-title">
                        <span class="tmdb-manual-match-modal__edge-name">
                          {edge.title}
                          {edge.year ? ` (${edge.year})` : ''}
                        </span>
                        {edgeType === 'primary' && (
                          <span class="tmdb-manual-match-modal__badge tmdb-manual-match-modal__badge--primary">主绑定</span>
                        )}
                        {edgeType === 'manual' && (
                          <span class="tmdb-manual-match-modal__badge">手动添加</span>
                        )}
                        {edge.matchStatus === 'notFound' && (
                          <span class="tmdb-manual-match-modal__badge tmdb-manual-match-modal__badge--invalid">
                            {ITEM_MATCH_STATUS_TAG_LABEL.notFound.label}
                          </span>
                        )}
                      </div>
                      <div class="tmdb-manual-match-modal__edge-meta">
                        {metaParts.filter(Boolean).join(' · ')}
                      </div>
                      {evidencePaths.length > 0 && (
                        <div
                          class="tmdb-manual-match-modal__edge-paths"
                          title={evidencePaths.join('\n')}
                        >
                          {evidencePaths[0]}
                          {evidencePaths.length > 1 ? ` 等 ${evidencePaths.length} 处` : ''}
                        </div>
                      )}
                    </div>
                    <div class="tmdb-manual-match-modal__edge-actions">
                      {edgeType === 'primary' && isManualMatch.value && (
                        <Button
                          size="small"
                          type="text"
                          danger
                          loading={unbinding.value}
                          onClick={() => void handleUnbind()}
                        >
                          解除绑定
                        </Button>
                      )}
                      {edgeType !== 'primary' && canSetPrimary(edge) && (
                        <Button
                          size="small"
                          type="text"
                          loading={settingPrimaryId.value === edge.id}
                          title="设为主绑定：资源主身份与标题将跟随该作品"
                          onClick={() => void handleSetPrimary(edge)}
                        >
                          设为主绑定
                        </Button>
                      )}
                      {edgeType !== 'primary' && (
                        <Button
                          size="small"
                          type="text"
                          danger
                          loading={removingEdgeId.value === edge.id}
                          onClick={() => void handleRemoveEdge(edge)}
                        >
                          移除
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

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
            {/* 搜索区域：一次搜全部平台，来源以 Tag 区分；不预填资源标题（标题常与内容无关） */}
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
                        class="tmdb-manual-match-modal__source-tag--clickable"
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

            {/* 搜索结果列表（当前来源，多选：按选择顺序编号，首位=主匹配） */}
            <MetaResultList
              results={allResult.value?.sources[activeSource.value]?.results ?? []}
              selected={selectedResults.value}
              loading={searching.value}
              error={allResult.value?.sources[activeSource.value]?.error ?? null}
              onToggle={handleToggle}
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
                  class="tmdb-manual-match-modal__full-width"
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
                  class="tmdb-manual-match-modal__full-width"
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
          </div>

          {/* 右栏：资源文件树（匹配依据；数据复用 adminDetail 的 fileTree） */}
          <aside class="tmdb-manual-match-modal__tree">
            <div class="tmdb-manual-match-modal__tree-head">
              <span class="tmdb-manual-match-modal__tree-title">资源文件树</span>
              {treeData.value && (
                <div class="tmdb-manual-match-modal__tree-actions">
                  <Button size="small" type="text" onClick={() => treeRef.value?.expandAll?.()}>
                    展开
                  </Button>
                  <Button size="small" type="text" onClick={() => treeRef.value?.collapseAll?.()}>
                    收起
                  </Button>
                </div>
              )}
            </div>
            {detailLoading.value ? (
              <div class="tmdb-manual-match-modal__tree-empty">
                <Spin />
              </div>
            ) : treeData.value ? (
              <div class="tmdb-manual-match-modal__tree-scroll">
                <FileTree ref={treeRef} node={treeData.value} />
              </div>
            ) : (
              <div class="tmdb-manual-match-modal__tree-empty">暂无文件树，可先执行「更新文件树」再匹配</div>
            )}
            {treeTruncated.value && (
              <div class="tmdb-manual-match-modal__tree-truncated">树已截断，仅含部分内容</div>
            )}
          </aside>
        </div>

        {/* 绑定后清理误配关联（0926）：默认开启；多选时语义=保留选中集合、移除其它 */}
        <div class="tmdb-manual-match-modal__purge">
          <div class="tmdb-manual-match-modal__purge-text">
            <span class="tmdb-manual-match-modal__purge-label">移除其它作品的识别关联</span>
            <span class="tmdb-manual-match-modal__purge-hint">
              {mode.value === 'search' && selectedResults.value.length > 1
                ? `绑定后仅保留选中的 ${selectedResults.value.length} 项关联，其余全部移除`
                : '判定为误配时开启；合集资源请关闭以保留多作品挂接'}
            </span>
          </div>
          <Switch
            checked={purgeForeignWorks.value}
            onChange={(v: any) => (purgeForeignWorks.value = v === true)}
          />
        </div>

        {/* 底部按钮 */}
        <div class="tmdb-manual-match-modal__footer">
          <Button onClick={() => emit('close')}>关闭</Button>
          {mode.value === 'search' ? (
            <Button
              type="primary"
              disabled={!selectedResults.value.length}
              loading={binding.value}
              onClick={handleBind}
            >
              {selectedResults.value.length > 1
                ? `绑定 ${selectedResults.value.length} 项`
                : '确认绑定'}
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
