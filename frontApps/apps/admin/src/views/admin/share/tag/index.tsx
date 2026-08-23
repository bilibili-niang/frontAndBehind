/**
 * Admin Share Tag Management
 *
 * Story: 5.4-tag-management
 * 列表与 CRUD：useSearchTable + useCrud
 */

import { defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useCrud, useSearchTable, useTableAction } from '@pkg/core'
import { adminCreateTag, adminUpdateTag, adminDeleteTag } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

interface TagRecord {
  id: string
  name: string
  slug: string
  useCount: number
}

export const routeMeta: RouteMeta = {
  title: '标签管理',
  icon: 'Tags',
  order: 3,
  requiresAuth: true,
  permission: 'share:manage'
}

export default defineComponent({
  name: 'AdminShareTag',
  setup() {
    const { onCreate, onUpdate, onRemove } = useCrud<TagRecord>({
      title: '标签',
      createTitle: '新增标签',
      updateTitle: '编辑标签',
      defaultValue: () => ({
        id: '',
        name: '',
        slug: '',
        useCount: 0
      }),
      schema: {
        type: 'object',
        properties: {
          name: {
            title: '名称',
            type: 'string',
            required: true,
            config: { placeholder: '请输入标签名称' }
          },
          slug: {
            title: 'Slug',
            type: 'string',
            required: true,
            config: { placeholder: '请输入标签 slug' }
          }
        },
        required: ['name', 'slug']
      },
      onCreate: (value) => adminCreateTag(value),
      onCreateSuccess: () => refresh(),
      onUpdate: (value) => adminUpdateTag(value.id, value),
      onUpdateSuccess: () => refresh()
    })

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-tag-list',
      title: '标签管理',
      className: 'admin-share-tag',
      requestURL: '/api/admin/share/tag/list',
      toolbar: (
        <Button type="primary" onClick={() => onCreate()}>
          + 新增标签
        </Button>
      ),
      table: {
        columns: [
          { dataIndex: 'name', title: '名称', width: 160 },
          { dataIndex: 'slug', title: 'Slug', width: 160 },
          { dataIndex: 'useCount', title: '引用次数', width: 120 },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 160,
            fixed: 'right',
            customRender: ({ record }: { record: TagRecord }) =>
              useTableAction({
                list: [
                  {
                    title: '编辑',
                    type: 'default',
                    onClick: () => onUpdate(record)
                  },
                  {
                    title: '删除',
                    type: 'danger',
                    onClick: () =>
                      onRemove(
                        () => adminDeleteTag(record.id),
                        () => refresh()
                      )
                  }
                ]
              })
          }
        ]
      }
    } as any)

    return () => <Table />
  }
})
