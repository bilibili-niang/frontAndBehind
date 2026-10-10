/**
 * Admin Share Report List - 后台侵权投诉列表
 *
 * C 端提交的网盘资源侵权投诉在此查看与处理（标记已处理/已忽略）。
 * 遵循 useSearchTable 惯例（requestURL 直连，onInterceptRequest 转换参数）。
 * 2026-10-10 增加多选批量处理（已处理/已忽略）——举报堆积时免逐条点。
 */

import { defineComponent, ref } from 'vue'
import { Button, Tag, message } from '@pkg/ui'
import { useSearchTable, useTableAction, useModal } from '@pkg/core'
import {
  adminHandleShareReport,
  adminBatchHandleShareReport,
  type ShareReportItem
} from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import { REPORT_STATUS_LABEL, REPORT_STATUS_TAG_CONFIG, REPORT_STATUS_TAG_OPTIONS } from '@/constants/share'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '侵权投诉',
  order: 5,
  requiresAuth: true,
  role: 'admin'
}

/** 批量单次上限（与资源列表批量操作同口径） */
const BATCH_LIMIT = 500

export default defineComponent({
  name: 'AdminShareReportList',
  setup() {
    const statusOptions = REPORT_STATUS_TAG_OPTIONS

    // 多选批量处理：selectedRowKeys 引用外部 ref；rowSelection 在函数式 table() 内
    // 每次渲染重建取最新值（§17.3，与资源列表/条目管理同模式）
    const selectedRowKeys = ref<string[]>([])
    const clearSelection = () => {
      selectedRowKeys.value = []
    }
    const makeRowSelection = () => ({
      selectedRowKeys: selectedRowKeys.value,
      onChange: (keys: (string | number)[]) => {
        selectedRowKeys.value = keys.map(String)
      }
    })

    // 批量处理：status 1=已处理 / 2=已忽略（批量统一附注选填；同态/不存在后端自动跳过）
    const openBatchHandleModal = (targetStatus: 1 | 2) => {
      const ids = selectedRowKeys.value
      if (!ids.length) {
        message.warning('请先勾选要处理的投诉')
        return
      }
      if (ids.length > BATCH_LIMIT) {
        message.warning(`单次最多操作 ${BATCH_LIMIT} 条，当前已选 ${ids.length} 条，请减少选中数量`)
        return
      }
      const label = targetStatus === 1 ? '已处理' : '忽略'
      const note = ref('')
      let modal: { close?: () => void } | null = null
      const submitBatch = async () => {
        try {
          const res = await adminBatchHandleShareReport({ ids, status: targetStatus, handleNote: note.value })
          if (res?.isSuccess()) {
            message.success(`批量${label}完成：处理 ${res.getData()?.handled ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`)
          }
          modal?.close?.()
          refresh()
          clearSelection()
        } catch {
          // 失败提示由 reqToast 统一处理
        }
      }
      modal = useModal({
        title: `批量${label}`,
        width: 480,
        rootClassName: 'share-report-handle-modal',
        content: () => (
          <div class="share-report-handle">
            <p class="share-report-handle__reason">
              将对选中的 <b>{ids.length}</b> 条投诉执行<b>{label}</b>操作；已是该状态的记录自动跳过。
            </p>
            <textarea
              class="share-report-handle__note"
              v-model:value={note.value}
              rows={3}
              maxlength={255}
              placeholder={`处理备注（选填，批量统一附注），如：${targetStatus === 1 ? '已核实并下架对应资源' : '证据不足，不予处理'}`}
            />
          </div>
        ),
        actions: () => (
          <>
            <Button type="primary" onClick={submitBatch}>
              确认{label}
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        )
      })
    }

    // 处理弹窗：填备注 → 提交（已处理=1 / 已忽略=2）
    const openHandleModal = (record: ShareReportItem, targetStatus: 1 | 2) => {
      const note = ref('')
      let modal: { close?: () => void } | null = null
      const submitHandle = async () => {
        try {
          await adminHandleShareReport({ id: record.id, status: targetStatus, handleNote: note.value })
          modal?.close?.()
          refresh()
        } catch {
          message.error('处理失败')
        }
      }
      modal = useModal({
        title: targetStatus === 1 ? '标记已处理' : '忽略投诉',
        width: 480,
        rootClassName: 'share-report-handle-modal',
        content: () => (
          <div class="share-report-handle">
            <p class="share-report-handle__reason" title={record.reason}>{record.reason}</p>
            <textarea
              class="share-report-handle__note"
              v-model:value={note.value}
              rows={3}
              maxlength={255}
              placeholder={targetStatus === 1 ? '处理备注（选填），如：已核实并下架该资源' : '忽略原因（选填），如：投诉证据不足'}
            />
          </div>
        ),
        actions: () => (
          <>
            <Button type="primary" onClick={submitHandle}>
              确认{targetStatus === 1 ? '已处理' : '忽略'}
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        )
      })
    }

    // 批量工具条（函数式插槽：选中计数随 ref 响应更新）
    const renderToolbar = () => (
      <div class="share-report-batch-bar">
        {selectedRowKeys.value.length > 0 && (
          <span class="share-report-batch-bar__selection">
            <span class="share-report-batch-bar__count">已选 {selectedRowKeys.value.length} 条</span>
            <Button type="primary" onClick={() => openBatchHandleModal(1)}>
              批量已处理
            </Button>
            <Button onClick={() => openBatchHandleModal(2)}>
              批量忽略
            </Button>
            <Button type="text" onClick={clearSelection}>
              取消选择
            </Button>
          </span>
        )}
      </div>
    )

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-report-list',
      title: '侵权投诉',
      className: 'admin-share-report-list',
      requestURL: '/api/share/report/list',
      filter: {
        list: [
          { key: 'keyword', label: '关键词', type: 'input', fixed: true, flex: 4, minWidth: 220 },
          {
            key: 'status',
            label: '处理状态',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: REPORT_STATUS_TAG_OPTIONS, placeholder: '全部' }
          }
        ]
      },
      onInterceptRequest: (params) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword,
        status:
          params.status !== undefined && params.status !== null && params.status !== '' && params.status !== 'all'
            ? Number(params.status)
            : undefined
      }),
      table: () => ({
        rowSelection: makeRowSelection(),
        columns: [
          { dataIndex: 'createdAt', title: '投诉时间', width: 170 },
          {
            dataIndex: 'reason',
            title: '投诉说明',
            width: 320,
            ellipsis: true
          },
          {
            dataIndex: 'contact',
            title: '联系方式',
            width: 160,
            ellipsis: true,
            customRender: ({ text }: any) => text || '-'
          },
          {
            dataIndex: 'status',
            title: '处理状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = REPORT_STATUS_TAG_CONFIG[Number(text)]
              return conf ? <Tag color={conf.color} size="small">{conf.label}</Tag> : REPORT_STATUS_LABEL[Number(text)] || '-'
            }
          },
          {
            dataIndex: 'handleNote',
            title: '处理备注',
            width: 200,
            ellipsis: true,
            customRender: ({ text }: any) => text || '-'
          },
          {
            dataIndex: 'action',
            title: '操作',
            width: 160,
            fixed: 'right',
            customRender: ({ record }: any) => {
              const actions =
                Number(record.status) === 0
                  ? [
                      { label: '已处理', onClick: () => openHandleModal(record, 1) },
                      { label: '忽略', onClick: () => openHandleModal(record, 2) }
                    ]
                  : [{ label: '重新处理', onClick: () => openHandleModal(record, 1) }]
              return useTableAction({ list: actions })
            }
          }
        ]
      })
    }, { toolbar: renderToolbar })

    return () => <Table />
  },
})
