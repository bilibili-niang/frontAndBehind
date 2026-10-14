/**
 * Admin Share Items - 条目管理（share_item 内容条目）
 *
 * 管理后台对内容条目的列表/编辑/隐藏/合并/删除/成员资源管理。
 * 范式照抄 views/admin/share/list（useSearchTable + useTableAction + routeMeta），
 * 布局高度机制采用 shareHealth 先例（routeMeta.fillHeight + st-* 稳定化链）。
 *
 * 后端契约：
 * - GET    /api/admin/share/items                列表（keyword/kind/matchStatus/status/externalSource）
 * - GET    /api/admin/share/items/:id            详情（含成员资源 edges）
 * - PUT    /api/admin/share/items/:id            编辑（409 = 同键冲突，展示后端 msg）
 * - POST   /api/admin/share/items/:id/status     显示/隐藏（0/1）
 * - POST   /api/admin/share/items/:id/merge-into/:targetId  合并（移交关联边并删除当前条目）
 * - DELETE /api/admin/share/items/:id            删除（同时删除全部关联边）
 * - DELETE /api/admin/share/items/:id/edges/:shareId        解绑边（条目无关联时一并删除条目）
 */

import { defineComponent, ref, computed } from 'vue'
import { Button, Input, Modal, Tag, message } from '@pkg/ui'
import { useModal, useSearchTable, useTableAction } from '@pkg/core'
import { useModalHost } from '@/composables/useModalHost'
import { tmdbImageUrl } from '@pkg/utils'
import { useShareAsyncJob } from '@/composables/useShareAsyncJob'
import {
  adminDeleteShareItem,
  adminMergeShareItem,
  adminSetShareItemStatus,
  adminEnrichShareItems,
  type ItemEnrichProgress,
  type ItemEnrichFinished,
  type ShareItemAdminRow
} from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import {
  ITEM_STATUS,
  ITEM_STATUS_TAG_LABEL,
  ITEM_STATUS_TAG_OPTIONS,
  ITEM_MATCH_STATUS_TAG_LABEL,
  ITEM_MATCH_STATUS_TAG_OPTIONS,
  KIND_TAG_LABEL,
  KIND_TAG_OPTIONS,
  ITEM_EXTERNAL_SOURCE_TAG_LABEL,
  SHARE_MODAL_WIDTH
} from '@/constants/share'
import ItemEditModal from './components/ItemEditModal'
import ItemEdgesModal from './components/ItemEdgesModal'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '条目管理',
  order: 2,
  requiresAuth: true,
  role: 'admin',
  // 数据列表页锁高：卡片锁到内容区视口，表格内部滚动（筛选/分页常驻），见 routeMeta.ts 说明
  fillHeight: true
}

export default defineComponent({
  name: 'AdminShareItems',
  setup() {
    const modalHost = useModalHost();
    // 移动端视口（标题列固定左侧 + 收窄用；matchMedia 监听横竖屏/拉窗切换）
    const mobileMq = window.matchMedia('(max-width: 768px)')
    const isMobileViewport = ref(mobileMq.matches)
    mobileMq.addEventListener('change', (e) => { isMobileViewport.value = e.matches })

    // ========== 显示/隐藏切换（调 status 接口后刷新；非破坏性操作无需二次确认） ==========
    const handleToggleStatus = async (record: ShareItemAdminRow) => {
      const next = record.status === ITEM_STATUS.SHOW ? ITEM_STATUS.HIDDEN : ITEM_STATUS.SHOW
      const res = await adminSetShareItemStatus(record.id, next).reqToast({
        successMsg: next === ITEM_STATUS.SHOW ? '已显示' : '已隐藏'
      })
      if (res) refresh()
    }

    // ========== 删除（二次确认：同时删除全部资源关联边） ==========
    const handleRemove = (record: ShareItemAdminRow) => {
      Modal.confirm({
        title: '删除条目',
        content: `确定删除条目「${record.title}」吗？将同时删除全部 ${record.versionCount} 条资源关联边，C 端立即不可见且不可恢复。`,
        okText: '删除',
        okType: 'danger',
        cancelText: '取消',
        onOk: async () => {
          const res = await adminDeleteShareItem(record.id).reqToast({ successMsg: '已删除' })
          if (res) refresh()
        }
      })
    }

    // ========== 合并（输入目标条目 ID + 危险确认文案；按钮放 content 内保证 loading 响应式） ==========
    const handleMerge = (record: ShareItemAdminRow) => {
      const targetId = ref('')
      const merging = ref(false)

      const submit = async (close: () => void) => {
        const tid = targetId.value.trim()
        if (!tid) {
          message.warning('请输入目标条目 ID')
          return
        }
        if (tid === record.id) {
          message.warning('目标条目不能是当前条目自己')
          return
        }
        merging.value = true
        try {
          const res = await adminMergeShareItem(record.id, tid)
          message.success(`合并完成，已移交 ${res.getData()?.movedEdges ?? 0} 条资源关联`)
          close()
          refresh()
        } catch (e: any) {
          // 失败（目标不存在/自合并等）展示后端 msg；HTTP 200 + success=false 时 reject 携带 msg
          message.error(e?.response?.data?.msg || e?.message || '合并失败')
        } finally {
          merging.value = false
        }
      }

      modalHost.open({
        title: '合并条目',
        width: SHARE_MODAL_WIDTH.CONFIRM,
        // content 必须是渲染函数：受控 Input 更新 ref 后弹窗内容才会重渲染（见标签管理页 promptInput 注释）
        content: (close) => (
          <div class="admin-share-items-confirm">
            <p class="admin-share-items-confirm__line">
              将把当前条目的<b>全部资源关联</b>移交给目标条目，并<b>删除当前条目</b>。
            </p>
            <p class="admin-share-items-confirm__line">
              <span class="admin-share-items-confirm__label">当前条目</span>
              <span>
                {record.title}（ID: {record.id}）
              </span>
            </p>
            <Input
              value={targetId.value}
              onUpdate:value={(v: string) => (targetId.value = v)}
              placeholder="输入目标条目 ID"
              onPressEnter={() => submit()}
            />
            <p class="admin-share-items-confirm__warn">合并后当前条目将被删除且不可恢复，请确认目标条目 ID 无误。</p>
            <div class="admin-share-items-confirm__actions">
              <Button onClick={close}>取消</Button>
              <Button type="primary" danger loading={merging.value} onClick={() => submit(close)}>
                确认合并
              </Button>
            </div>
          </div>
        )
      })
    }

    // ========== 编辑弹窗（保存成功后由子组件回调刷新并关闭） ==========
    const handleEdit = (record: ShareItemAdminRow) => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '编辑条目',
        width: SHARE_MODAL_WIDTH.ITEM_EDIT,
        content: () => (
          <ItemEditModal
            item={record}
            onSuccess={() => {
              refresh()
              modal?.close?.()
            }}
            onClose={() => modal?.close?.()}
          />
        )
      })
    }

    // ========== 成员资源弹窗（详情 edges 表格；解绑后回调刷新列表） ==========
    const handleViewEdges = (record: ShareItemAdminRow) => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '成员资源',
        width: SHARE_MODAL_WIDTH.ITEM_EDGES,
        content: () => (
          <ItemEdgesModal
            item={record}
            onChanged={() => refresh()}
            onClose={() => modal?.close?.()}
          />
        ),
        actions: () => <Button onClick={() => modal?.close?.()}>关闭</Button>
      })
    }

    // ========== 多选批量 TMDB 刮削（.docs/09-29/条目批量TMDB刮削需求.md） ==========
    // selectedRowKeys 引用外部 ref；rowSelection 在函数式 table() 内每次渲染重建取最新值（§17.3）
    const selectedRowKeys = ref<string[]>([])
    const clearSelection = () => {
      selectedRowKeys.value = []
    }

    const itemEnrichJob = useShareAsyncJob<ItemEnrichProgress, ItemEnrichFinished>({
      msgKey: 'admin-share-items-enrich',
      emptyMessage: '没有可刮削的条目',
      runningLabel: '条目刮削中',
      topicPrefix: 'share:item-enrich',
      // 单条 enrichByTitle 1-2s（TMDB 外网），缓存命中更快；估 2s/条 + 60s 缓冲
      estimateMsPerItem: 2_000,
      bufferMs: 60_000,
      start: () => adminEnrichShareItems(selectedRowKeys.value),
      formatProgress: (s, c, t) =>
        `条目刮削中 ${c}/${t}（成功 ${s.enriched} / 未命中 ${s.notFound} / 跳过 ${s.skipped} / 失败 ${s.failed}）…`,
      formatDone: (s, t) =>
        `条目刮削完成：成功 ${s.enriched} / 未命中 ${s.notFound} / 跳过 ${s.skipped} / 失败 ${s.failed}，共 ${t} 条`,
      onFinished: () => refresh()
    })

    const handleEnrichSelected = () => {
      if (!selectedRowKeys.value.length) {
        message.warning('请先勾选要刮削的条目')
        return
      }
      if (selectedRowKeys.value.length > 500) {
        message.warning(`单次最多刮削 500 条，当前已选 ${selectedRowKeys.value.length} 条`)
        return
      }
      itemEnrichJob.run()
      clearSelection()
    }

    // toolbar 渲染函数插槽（选中计数/按钮禁用态随 ref 响应更新）
    const renderToolbar = () => (
      <div class="admin-share-items-batch-bar">
        {selectedRowKeys.value.length > 0 && (
          <span class="admin-share-items-batch-bar__selection">
            <span class="admin-share-items-batch-bar__count">已选 {selectedRowKeys.value.length} 条</span>
            <Button type="primary" disabled={itemEnrichJob.active.value} onClick={handleEnrichSelected}>
              TMDB 刮削
            </Button>
            <Button type="text" onClick={clearSelection}>
              取消选择
            </Button>
          </span>
        )}
      </div>
    )

    // ========== 列表（useSearchTable） ==========
    // toolbar 用渲染函数插槽；useSearchTable 只把第二参 slots 透传给 SearchTable（_Table 函数组件不吃 v-slots）
    const { Table, refresh } = useSearchTable({
      key: 'admin-share-items',
      title: '条目管理',
      className: 'admin-share-items',
      requestURL: '/api/admin/share/items',
      filter: {
        list: [
          { key: 'keyword', label: '标题', type: 'input', fixed: true, flex: 4, minWidth: 220 },
          {
            key: 'kind',
            label: '类型',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: KIND_TAG_OPTIONS, placeholder: '全部类型' }
          },
          {
            key: 'matchStatus',
            label: '匹配状态',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: ITEM_MATCH_STATUS_TAG_OPTIONS, placeholder: '全部状态' }
          },
          {
            key: 'status',
            label: '状态',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: ITEM_STATUS_TAG_OPTIONS, placeholder: '全部' }
          }
        ]
      },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword || undefined,
        kind: params.kind || undefined,
        matchStatus: params.matchStatus || undefined,
        // 数字枚举显式转换（避免后端收到 '0' 字符串误判）
        status:
          params.status !== undefined && params.status !== null && params.status !== ''
            ? Number(params.status)
            : undefined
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
            dataIndex: 'posterPath',
            title: '海报',
            width: 76,
            customRender: ({ record }: any) => {
              // posterPath 经后端图片代理（tmdbImageUrl）；完整 URL 原样返回
              const url = tmdbImageUrl(record.posterPath, 'w92')
              if (!url) {
                return <span class="admin-share-items-poster admin-share-items-poster--empty">无</span>
              }
              return <img class="admin-share-items-poster" src={url} alt={record.title} loading="lazy" />
            }
          },
          // 固定宽 + ellipsis：长标题截断悬停显示，title 挂 groupKey 便于排查合并目标；
          // 移动端横滚时标题固定左侧保持行上下文（2026-10-09 移动端展示优化）
          {
            dataIndex: 'title',
            title: '标题',
            width: isMobileViewport.value ? 150 : 260,
            fixed: isMobileViewport.value ? 'left' : undefined,
            ellipsis: true,
            customRender: ({ record }: any) => (
              <span class="admin-share-items-title" title={record.groupKey}>
                {record.title}
              </span>
            )
          },
          {
            dataIndex: 'kind',
            title: '类型',
            width: 90,
            customRender: ({ text }: any) => {
              const conf = KIND_TAG_LABEL[text as string]
              return conf ? <Tag color={conf.color} size="small">{conf.label}</Tag> : text || '-'
            }
          },
          {
            dataIndex: 'seasonNumber',
            title: '季',
            width: 80,
            customRender: ({ text }: any) => (text > 0 ? `第 ${text} 季` : '-')
          },
          {
            dataIndex: 'externalSource',
            title: '外部来源',
            width: 110,
            customRender: ({ text }: any) => {
              if (!text) return '-'
              const conf = ITEM_EXTERNAL_SOURCE_TAG_LABEL[text as string]
              return conf ? <Tag color={conf.color} size="small">{conf.label}</Tag> : text
            }
          },
          {
            dataIndex: 'matchStatus',
            title: '匹配状态',
            width: 100,
            customRender: ({ record }: any) => {
              const conf = ITEM_MATCH_STATUS_TAG_LABEL[record.matchStatus as string]
              if (!conf) return record.matchStatus || '-'
              // hover 展示匹配置信度
              const tip =
                typeof record.matchConfidence === 'number'
                  ? `置信度 ${record.matchConfidence}`
                  : undefined
              return (
                <Tag color={conf.color} size="small" title={tip}>
                  {conf.label}
                </Tag>
              )
            }
          },
          { dataIndex: 'versionCount', title: '版本数', width: 80 },
          {
            dataIndex: 'status',
            title: '状态',
            width: 80,
            customRender: ({ text }: any) => {
              const conf = ITEM_STATUS_TAG_LABEL[text as number]
              return conf ? <Tag color={conf.color} size="small">{conf.label}</Tag> : '-'
            }
          },
          {
            dataIndex: 'updatedAt',
            title: '更新时间',
            width: 160,
            customRender: ({ text }: any) => (text ? new Date(text).toLocaleString() : '-')
          },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 300,
            fixed: 'right',
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  // useTableAction 仅区分 default/danger 样式，其余动作统一 default
                  { title: '编辑', type: 'default', onClick: () => handleEdit(record) },
                  { title: '成员资源', type: 'default', onClick: () => handleViewEdges(record) },
                  {
                    title: record.status === ITEM_STATUS.SHOW ? '隐藏' : '显示',
                    type: 'default',
                    onClick: () => handleToggleStatus(record)
                  },
                  { title: '合并', type: 'default', onClick: () => handleMerge(record) },
                  { title: '删除', type: 'danger', onClick: () => handleRemove(record) }
                ]
              })
          }
        ]
      })
    } as any, { toolbar: renderToolbar })

    // toolbar 用渲染函数插槽（useSearchTable 只把第二参 slots 透传给 SearchTable）
    return () => <Table />
  }
})
