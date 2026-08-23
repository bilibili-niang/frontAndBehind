/**
 * Admin Share Comment Management
 *
 * Story: 5.6-comment-management
 * useSearchTable + useCrud 列表操作
 */

import { defineComponent } from 'vue'
import { useCrud, useSearchTable, useTableAction } from '@pkg/core'
import { adminDeleteComment, adminRecentComments } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

interface CommentRecord {
  id: string
  userId: string
  content: string
  createdAt: string
}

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
    const { onRemove } = useCrud<CommentRecord>({ title: '评论', schema: { type: 'object', properties: {} } })

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-comment-list',
      title: '评论管理',
      className: 'admin-share-comment',
      requestURL: '/api/admin/share/comment/recent',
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
            customRender: ({ record }: { record: CommentRecord }) =>
              useTableAction({
                list: [
                  {
                    title: '删除',
                    type: 'danger',
                    onClick: () =>
                      onRemove(
                        () => adminDeleteComment(record.id),
                        () => refresh()
                      )
                  }
                ]
              })
          }
        ]
      }
    } as any)

    return () => <Table class="admin-share-comment" />
  }
})
