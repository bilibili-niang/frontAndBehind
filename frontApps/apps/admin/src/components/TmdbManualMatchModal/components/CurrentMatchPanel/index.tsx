/**
 * CurrentMatchPanel - 当前匹配面板（TmdbManualMatchModal 子组件）
 *
 * 2026-10-27 自 TmdbManualMatchModal 原地拆出（纯移动不改逻辑）：
 * 展示资源当前挂载的全部作品条目边（主绑定 / 手动添加 / AI 识别证据分型），
 * 支持解除主绑定、设为主绑定、单条移除、非主绑定边多选批量移除。
 * detail 由父级统一加载（父级右栏文件树共用同一份数据，避免双请求），
 * 本组件只消费；边操作成功后 emit('changed')，由父级刷新 detail 并转发 success。
 * 样式沿用父级已加载 index.scss 的 __current/__edge BEM 完整类名，本组件不建 scss。
 */
import { defineComponent, computed, ref } from 'vue'
import { Button, Checkbox, Spin, message } from '@pkg/ui'
import {
  adminTmdbUnbind,
  adminSetPrimaryItem,
  adminDeleteShareItemEdge,
  type ShareItem,
  type ShareItemEdge
} from '@/api/share'
import {
  KIND_TAG_LABEL,
  ITEM_EXTERNAL_SOURCE_TAG_LABEL,
  ITEM_MATCH_STATUS_TAG_LABEL
} from '@/constants/share'
import { tmdbImageUrl } from '@pkg/utils'
import { useConfirmAction } from '@/composables/useConfirmAction'

export default defineComponent({
  name: 'CurrentMatchPanel',
  props: {
    /** 资源 ID：边操作接口入参（原 handleXxx 里的 props.share.id） */
    shareId: { type: String, required: true },
    /** 管理端详情（tmdbMeta / manualMatch / shareItems 边列表），由父级加载下发 */
    detail: { type: Object as () => ShareItem | null, default: null },
    detailLoading: { type: Boolean, default: false },
    detailError: { type: Boolean, default: false }
  },
  emits: ['changed', 'reload'],
  setup(props, { emit }) {
    const isManualMatch = computed(() => props.detail?.manualMatch === true)
    /** 当前挂载的全部作品边，主绑定条目排最前 */
    const currentEdges = computed<ShareItemEdge[]>(() => {
      const edges = props.detail?.shareItems ?? []
      return [...edges].sort((a, b) => Number(!a.isPrimary) - Number(!b.isPrimary))
    })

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

    // ---- 解除主绑定（清除 tmdbMeta + manualMatch + 主绑定镜像边；危险操作走 useConfirmAction 二次确认） ----
    const unbinding = ref(false)
    const doUnbind = async () => {
      unbinding.value = true
      try {
        // 成功/失败提示由 api 层 reqToast 统一处理（失败 resolve null）
        const res = await adminTmdbUnbind({ shareId: props.shareId })
        if (res) emit('changed')
      } finally {
        unbinding.value = false
      }
    }
    const handleUnbind = () => {
      useConfirmAction({
        title: '解除主绑定',
        content: () => '将清除该资源的 TMDB 主绑定与手动匹配记录，并移除主绑定镜像边，确定解除吗？',
        confirmText: '解除绑定',
        danger: true,
        onConfirm: doUnbind
      })
    }

    // ---- 移除单条作品边（条目管理同款接口；条目因此无边时后端连带删除；危险操作走 useConfirmAction 二次确认） ----
    const removingEdgeId = ref('')
    const doRemoveEdge = async (edge: ShareItemEdge) => {
      removingEdgeId.value = edge.id
      try {
        const res = await adminDeleteShareItemEdge(edge.id, props.shareId).reqToast({
          successMsg: '已移除该作品关联',
          errorMsg: '移除关联失败'
        })
        if (res) {
          selectedEdgeIds.value = selectedEdgeIds.value.filter(id => id !== edge.id)
          emit('changed')
        }
      } finally {
        removingEdgeId.value = ''
      }
    }
    const handleRemoveEdge = (edge: ShareItemEdge) => {
      useConfirmAction({
        title: '移除作品关联',
        content: () => `确定移除作品「${edge.title}」的关联吗？条目因此无边时后端将连带删除条目。`,
        confirmText: '移除',
        danger: true,
        onConfirm: () => doRemoveEdge(edge)
      })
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
    const doBatchRemove = async () => {
      batchRemoving.value = true
      try {
        let removed = 0
        for (const id of selectedEdgeIds.value) {
          // 失败逐条 reqToast 提示（showSuccess:false 由循环末尾统一汇总成功数）
          const res = await adminDeleteShareItemEdge(id, props.shareId).reqToast({
            showSuccess: false,
            errorMsg: '移除关联失败'
          })
          if (res) removed++
        }
        message.success(`已移除 ${removed} 项作品关联`)
        selectedEdgeIds.value = []
        emit('changed')
      } finally {
        batchRemoving.value = false
      }
    }
    const handleBatchRemove = () => {
      const count = selectedEdgeIds.value.length
      useConfirmAction({
        title: '批量移除作品关联',
        content: () => `确定移除勾选的 ${count} 项作品关联吗？条目因此无边时后端将连带删除条目。`,
        confirmText: '批量移除',
        danger: true,
        onConfirm: doBatchRemove
      })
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
        const res = await adminSetPrimaryItem({ shareId: props.shareId, itemId: edge.id })
        if (res?.isSuccess()) {
          message.success(`已将「${edge.title}」设为主绑定`)
          emit('changed')
        }
      } finally {
        // 失败提示由 api 层 reqToast 统一处理（失败 resolve null），这里只负责复位 loading
        settingPrimaryId.value = ''
      }
    }

    return () => (
      <div class="tmdb-manual-match-modal__current">
        <div class="tmdb-manual-match-modal__current-head">
          <span class="tmdb-manual-match-modal__current-title">当前匹配</span>
          {!props.detailLoading && !props.detailError && (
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
        {props.detailLoading ? (
          <div class="tmdb-manual-match-modal__current-state">
            <Spin />
          </div>
        ) : props.detailError ? (
          <div class="tmdb-manual-match-modal__current-state">
            <span>当前匹配加载失败</span>
            <Button size="small" onClick={() => emit('reload')}>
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
    )
  }
})
