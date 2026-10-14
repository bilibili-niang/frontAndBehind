/**
 * Admin Share Review - 资源审查（无效/无树候选队列，2026-10-13）
 *
 * 人工审查 + 硬删入口（非 LLM）：按维度圈出候选，硬删前强制复检
 * （重新跑链接探测，仍判 linkStatus=2 才放行）。复检与删除复用既有接口：
 * - 复检：POST /api/share/link-check { ids, limit } + WS share:link-check:{jobId}:*
 * - 删活行：batch-delete（软删）→ batch-hard-delete（物理删）两步双保险
 * - 删回收站行：直接 batch-hard-delete（该批已经过 shareMaintain 14 天软删门槛）
 * 范式照抄 views/admin/share/items（useSearchTable + 多选 + useShareAsyncJob）。
 *
 * 后端契约：
 * - GET /api/admin/share/review/summary   各维度候选计数
 * - GET /api/admin/share/review/list      候选分页（dimension=invalid|invalidNoTree|noTree|recycled）
 */

import { defineComponent, ref, onMounted } from 'vue'
import { Button, Modal, Tag, message } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'
import { useShareAsyncJob } from '@/composables/useShareAsyncJob'
import {
  adminReviewSummary,
  adminReviewList,
  adminLinkCheck,
  adminBatchDeleteShare,
  adminBatchHardDeleteShare,
  type ShareReviewSummary,
  type ShareReviewRow,
  type ShareReviewDimension,
  type LinkCheckProgress,
  type LinkCheckSummary
} from '@/api/share'
import { LINK_STATUS_TAG_LABEL } from '@/constants/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '资源审查',
  order: 3,
  requiresAuth: true,
  role: 'admin',
  // 数据列表页锁高：卡片锁到内容区视口，表格内部滚动（照条目管理页先例）
  fillHeight: true
}

interface DimensionConfig {
  key: ShareReviewDimension
  label: string
  desc: string
  /** 该维度允许的动作（硬删候选才允许；noTree 仅参考） */
  canRecheck: boolean
  canHardDelete: boolean
}

const DIMENSIONS: DimensionConfig[] = [
  { key: 'invalid', label: '失效资源', desc: '链接确定性失效（复检仍失效可删）', canRecheck: true, canHardDelete: true },
  { key: 'invalidNoTree', label: '失效且无树', desc: '最安全的硬删对象', canRecheck: true, canHardDelete: true },
  { key: 'noTree', label: '无树（参考）', desc: '含活链缺码，仅展示不作硬删候选', canRecheck: true, canHardDelete: false },
  { key: 'recycled', label: '回收站失效', desc: '已软删的失效资源，免复检直接硬删', canRecheck: false, canHardDelete: true }
]

export default defineComponent({
  name: 'AdminShareReview',
  setup() {
    const dimension = ref<ShareReviewDimension>('invalid')
    const summary = ref<ShareReviewSummary | null>(null)

    const dimensionConf = () => DIMENSIONS.find(d => d.key === dimension.value)!

    const refreshSummary = async () => {
      const res = await adminReviewSummary()
      if (res?.isSuccess()) summary.value = res.getData()
    }
    onMounted(refreshSummary)

    // ========== 多选（§17.3：table 函数式，rowSelection 引用外部 ref） ==========
    const selectedRowKeys = ref<string[]>([])
    const clearSelection = () => {
      selectedRowKeys.value = []
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-review',
      title: '资源审查',
      className: 'admin-share-review',
      requestURL: '/api/admin/share/review/list',
      filter: { list: [] },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        dimension: dimension.value
      }),
      table: () => ({
        rowSelection: {
          selectedRowKeys: selectedRowKeys.value,
          onChange: (keys: string[]) => {
            selectedRowKeys.value = keys
          }
        },
        columns: [
          {
            dataIndex: 'title',
            title: '标题',
            width: 280,
            fixed: 'left',
            ellipsis: true
          },
          { dataIndex: 'platform', title: '平台', width: 90 },
          {
            dataIndex: 'linkStatus',
            title: '链接状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = LINK_STATUS_TAG_LABEL[text as number]
              return conf ? <Tag color={conf.color} size="small">{conf.label}</Tag> : '-'
            }
          },
          {
            dataIndex: 'linkCheckReason',
            title: '判定依据',
            width: 220,
            ellipsis: true,
            customRender: ({ text }: any) => text || '-'
          },
          {
            dataIndex: 'extractCode',
            title: '提取码',
            width: 90,
            customRender: ({ text }: any) => text || '-'
          },
          {
            dataIndex: 'status',
            title: '运营状态',
            width: 90,
            customRender: ({ text }: any) => (text === 0 ? '上架' : text === 1 ? '下架' : String(text))
          },
          {
            dataIndex: 'linkCheckedAt',
            title: '检测时间',
            width: 160,
            customRender: ({ text }: any) => (text ? new Date(text).toLocaleString() : '-')
          },
          {
            dataIndex: 'deletedAt',
            title: '软删时间',
            width: 160,
            customRender: ({ text }: any) => (text ? new Date(text).toLocaleString() : '-')
          }
        ]
      })
    } as any, {
      toolbar: () => {
        const conf = dimensionConf()
        const count = selectedRowKeys.value.length
        return (
          <div class="admin-share-review-batch-bar">
            {count > 0 && (
              <span class="admin-share-review-batch-bar__selection">
                <span class="admin-share-review-batch-bar__count">已选 {count} 条</span>
                {conf.canRecheck && (
                  <Button loading={recheckJob.active.value} onClick={handleRecheckSelected}>
                    复检选中
                  </Button>
                )}
                {conf.canHardDelete && (
                  <Button type="primary" danger onClick={handleHardDeleteSelected}>
                    批量硬删
                  </Button>
                )}
                <Button type="text" onClick={clearSelection}>
                  取消选择
                </Button>
              </span>
            )}
          </div>
        )
      }
    })

    // ========== 复检（useShareAsyncJob：link-check 精确 ids + WS 进度 + 安全超时） ==========
    const recheckJob = useShareAsyncJob<LinkCheckProgress['summary'], LinkCheckSummary>({
      msgKey: 'admin-share-review-recheck',
      emptyMessage: '没有可复检的资源',
      runningLabel: '链接复检中',
      topicPrefix: 'share:link-check',
      // 单条探测数秒级；估 5s/条 + 60s 缓冲
      estimateMsPerItem: 5_000,
      bufferMs: 60_000,
      start: () => adminLinkCheck({ ids: selectedRowKeys.value, limit: 100 }),
      formatProgress: (s, c, t) => `链接复检中 ${c}/${t}（有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}）…`,
      formatDone: (s, t) => `复检完成：有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}，共 ${t} 条`,
      onFinished: () => {
        // 复检翻白（变有效/异常）的行自动移出候选：刷新列表与统计卡
        refresh()
        refreshSummary()
      }
    })

    const handleRecheckSelected = () => {
      const ids = selectedRowKeys.value
      if (!ids.length) {
        message.warning('请先勾选要复检的资源')
        return
      }
      // link-check 精确 ids 模式同样受 limit 上限（100）约束
      if (ids.length > 100) {
        message.warning(`单次最多复检 100 条，当前已选 ${ids.length} 条，请分批操作`)
        return
      }
      recheckJob.run()
      clearSelection()
    }

    // ========== 批量硬删（活行：软删 → 硬删两步；回收站：直接硬删） ==========
    const handleHardDeleteSelected = () => {
      const ids = selectedRowKeys.value
      if (!ids.length) {
        message.warning('请先勾选要删除的资源')
        return
      }
      if (ids.length > 500) {
        message.warning(`单次最多删除 500 条，当前已选 ${ids.length} 条，请分批操作`)
        return
      }
      const recycled = dimension.value === 'recycled'
      Modal.confirm({
        title: '批量硬删确认',
        content: `确定对选中的 ${ids.length} 条资源执行物理删除吗？${
          recycled
            ? '这批资源已软删且复检判定失效。'
            : '将先软删再彻底删除，仅「仍判定失效」的资源会被清理。'
        }删除后不可恢复，请确认无误。`,
        okText: '彻底删除',
        okType: 'danger',
        cancelText: '取消',
        onOk: async () => {
          if (!recycled) {
            // 硬删接口仅对已软删行生效：活行先批量软删（前端契约双步，任何一步失败即中止）
            const softRes = await adminBatchDeleteShare(ids)
            if (!softRes?.isSuccess()) return
          }
          const res = await adminBatchHardDeleteShare(ids)
          if (res?.isSuccess()) {
            const { deleted, skipped } = res.getData() ?? {}
            message.success(`彻底删除完成：删除 ${deleted ?? 0} 条，跳过 ${skipped ?? 0} 条`)
          }
          clearSelection()
          refresh()
          refreshSummary()
        }
      })
    }

    // ========== 维度统计卡（点击切换维度；Table 以维度为 key 重挂载回到第 1 页） ==========
    const handleSwitchDimension = (key: ShareReviewDimension) => {
      if (dimension.value === key) return
      dimension.value = key
      clearSelection()
    }

    const renderSummaryCards = () => (
      <div class="admin-share-review-cards">
        {DIMENSIONS.map(d => (
          <button
            key={d.key}
            type="button"
            class={[
              'admin-share-review-cards__item',
              dimension.value === d.key && 'admin-share-review-cards__item--active'
            ]}
            onClick={() => handleSwitchDimension(d.key)}
          >
            <span class="admin-share-review-cards__label">{d.label}</span>
            <span class="admin-share-review-cards__count">{summary.value?.[d.key] ?? '-'}</span>
            <span class="admin-share-review-cards__desc">{d.desc}</span>
          </button>
        ))}
      </div>
    )

    return () => (
      <div class="admin-share-review-page">
        {renderSummaryCards()}
        {/* key=维度：切换即重挂载列表（回到第 1 页，避免残留页码越界） */}
        <Table key={dimension.value} />
      </div>
    )
  }
})
