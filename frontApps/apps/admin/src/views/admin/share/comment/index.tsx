/**
 * Admin Share Comment Management
 *
 * Story: 5.6-comment-management
 * useSearchTable 列表（skill: use-search-table-modal）
 */
// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开

import { defineComponent } from 'vue'
import { Button, message, Modal } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'
import request from '@/api/request'
import { reqResolve } from '@pkg/utils'
import { adminRecentComments } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '评论管理',
  icon: 'Message',
  order: 5,
  requiresAuth: true,
  permission: 'share:manage'
}

export default defineComponent({
  name: 'AdminShareComment',
  setup() {
    const handleDelete = (record: any) => {
      Modal.confirm({
        title: '确认删除',
        content: '确定要删除此评论吗？',
        onOk: async () => {
          await reqResolve(request.delete(`/share/comment/delete/${record.id}`)).reqToast({ successMsg: '已删除' })
          refresh()
        }
      })
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-comment-list',
      title: '评论管理',
      className: 'admin-share-comment',
      requestURL: '/admin/share/comment/recent',
      table: {
        columns: [
          { dataIndex: 'userId', title: '用户 ID', width: 160 },
          {
            dataIndex: 'content',
            title: '评论内容',
            minWidth: 300,
            ellipsis: true
          },
          {
            dataIndex: 'createdAt',
            title: '时间',
            width: 180,
            customRender: ({ text }: any) => new Date(text).toLocaleString()
          },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 100,
            fixed: 'right',
            customRender: ({ record }: any) => (
              <Button size="small" danger onClick={() => handleDelete(record)}>删除</Button>
            )
          }
        ]
      }
    } as any)

    return () => <Table />
  }
})