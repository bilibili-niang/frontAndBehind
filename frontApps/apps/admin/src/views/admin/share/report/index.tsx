/**
 * Admin Share Report List - 后台侵权投诉列表
 *
 * C 端提交的网盘资源侵权投诉在此查看与处理（标记已处理/已忽略）。
 * 遵循 useSearchTable 惯例（requestURL 直连，onInterceptRequest 转换参数）。
 */

import { defineComponent, ref } from 'vue'
import { Button, Tag, message } from '@pkg/ui'
import { useSearchTable, useTableAction, useModal } from '@pkg/core'
import {
  adminHandleShareReport,
  type ShareReportItem
} from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import { REPORT_STATUS_LABEL, REPORT_STATUS_TAG_CONFIG, REPORT_STATUS_TAG_OPTIONS } from '@/constants/share'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '侵权投诉',
  icon: 'WarningOutlined',
  order: 5,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'AdminShareReportList',
  setup() {
    const statusOptions = REPORT_STATUS_TAG_OPTIONS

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
    })

    return () => <Table />
  },
})
