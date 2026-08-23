/**
 * Admin Share Report Queue
 *
 * Story: 5.5-report-queue
 * useSearchTable 列表（skill: use-search-table-modal）
 */

import { defineComponent } from 'vue'
import { Tag } from '@pkg/ui'
import { useSearchTable, useTableAction } from '@pkg/core'
import { adminHandleReport } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '举报队列',
  icon: 'Warning',
  order: 4,
  requiresAuth: true,
  permission: 'share:manage'
}

const REASON_LABEL = ['色情', '广告', '侵权', '其他']
const STATUS_LABEL = ['待处理', '已处理', '已忽略']

export default defineComponent({
  name: 'AdminShareReport',
  setup() {
    const handleAction = async (record: any, action: 'handled' | 'ignored') => {
      await adminHandleReport(record.id, action)
      refresh()
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-report-list',
      title: '举报队列',
      className: 'admin-share-report',
      requestURL: '/api/admin/share/report/pending',
      table: {
        columns: [
          { dataIndex: 'shareId', title: '分享 ID', width: 160 },
          { dataIndex: 'userId', title: '举报人', width: 160 },
          {
            dataIndex: 'reason',
            title: '原因',
            width: 100,
            customRender: ({ text }: any) => <Tag color="orange">{REASON_LABEL[text] || '-'}</Tag>
          },
          { dataIndex: 'description', title: '说明', minWidth: 200 },
          {
            dataIndex: 'status',
            title: '状态',
            width: 100,
            customRender: ({ text }: any) => <Tag>{STATUS_LABEL[text] || '-'}</Tag>
          },
          {
            dataIndex: 'createdAt',
            title: '举报时间',
            width: 180,
            customRender: ({ text }: any) => new Date(text).toLocaleString()
          },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 200,
            fixed: 'right',
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  {
                    title: '已处理',
                    type: 'default',
                    onClick: () => handleAction(record, 'handled')
                  },
                  {
                    title: '忽略',
                    type: 'danger',
                    onClick: () => handleAction(record, 'ignored')
                  }
                ]
              })
          }
        ]
      }
    } as any)

    return () => <Table class="admin-share-report" />
  }
})