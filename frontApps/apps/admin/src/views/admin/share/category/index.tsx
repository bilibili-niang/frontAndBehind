/**
 * Admin Share Category Management
 *
 * Story: 5.3-category-management
 * 列表与 CRUD：useSearchTable + useCrud
 */

import { defineComponent } from 'vue'
import { Button } from '@pkg/ui'
import { useCrud, useSearchTable, useTableAction } from '@pkg/core'
import {
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory
} from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

interface CategoryRecord {
  id: string
  name: string
  slug: string
  icon: string
  order: number
  description: string | null
}

export const routeMeta: RouteMeta = {
  title: '分类管理',
  icon: 'Appstore',
  order: 2,
  requiresAuth: true,
  permission: 'share:manage'
}

export default defineComponent({
  name: 'AdminShareCategory',
  setup() {
    const { onCreate, onUpdate, onRemove } = useCrud<CategoryRecord>({
      title: '分类',
      createTitle: '新增分类',
      updateTitle: '编辑分类',
      defaultValue: () => ({
        id: '',
        name: '',
        slug: '',
        icon: '',
        order: 0,
        description: ''
      }),
      schema: {
        type: 'object',
        properties: {
          name: {
            title: '名称',
            type: 'string',
            required: true,
            config: { placeholder: '如：电影' }
          },
          slug: {
            title: 'Slug',
            type: 'string',
            required: true,
            config: { placeholder: '如：movie' }
          },
          icon: {
            title: '图标',
            type: 'string',
            required: true,
            config: { placeholder: 'icon-park 图标名' }
          },
          order: {
            title: '排序',
            type: 'number',
            config: { placeholder: '请输入排序值' }
          },
          description: {
            title: '描述',
            type: 'string',
            widget: 'textarea',
            config: { placeholder: '请输入分类描述', rows: 3 }
          }
        },
        required: ['name', 'slug', 'icon']
      },
      onCreate: (value) => adminCreateCategory(value),
      onCreateSuccess: () => refresh(),
      onUpdate: (value) => adminUpdateCategory(value.id, value),
      onUpdateSuccess: () => refresh()
    })

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-category-list',
      title: '分类管理',
      className: 'admin-share-category',
      requestURL: '/api/admin/share/category/list',
      toolbar: (
        <Button type="primary" onClick={() => onCreate()}>
          + 新增分类
        </Button>
      ),
      table: {
        columns: [
          { dataIndex: 'icon', title: '图标', width: 80 },
          { dataIndex: 'name', title: '名称', width: 120 },
          { dataIndex: 'slug', title: 'Slug', width: 120 },
          { dataIndex: 'order', title: '排序', width: 80 },
          { dataIndex: 'description', title: '描述', minWidth: 200 },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 160,
            fixed: 'right',
            customRender: ({ record }: { record: CategoryRecord }) =>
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
                        () => adminDeleteCategory(record.id),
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
