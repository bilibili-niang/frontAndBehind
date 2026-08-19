/**
 * Admin Share Category Management
 *
 * Story: 5.3-category-management
 * 列表：useSearchTable（skill: use-search-table-modal）
 */
// @ts-nocheck - 临时方案：SearchTable/UI 组件 props 类型不完整（3 处 TS2322 报错），统一在 ui 库重构时再放开
// 表单：Modal + Form（项目标准 Modal 用法）

import { defineComponent, ref } from 'vue'
import { Input, Button, Modal, Form, message } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'
import { adminCreateCategory, adminUpdateCategory, adminDeleteCategory } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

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
    const showModal = ref(false)
    const editing = ref<any>(null)
    const form = ref({ name: '', slug: '', icon: '', order: 0, description: '' })
    let listRefresh: (() => void) | null = null

    const handleAdd = () => {
      editing.value = null
      form.value = { name: '', slug: '', icon: '', order: 0, description: '' }
      showModal.value = true
    }

    const handleEdit = (record: any) => {
      editing.value = record
      form.value = { name: record.name, slug: record.slug, icon: record.icon, order: record.order, description: record.description || '' }
      showModal.value = true
    }

    const handleSave = async () => {
      if (!form.value.name?.trim() || !form.value.slug?.trim()) {
        return message.warning('名称和 slug 必填')
      }
      const res = editing.value
        ? await adminUpdateCategory(editing.value.id, form.value)
        : await adminCreateCategory(form.value)
      if (res.success) {
        message.success(editing.value ? '更新成功' : '创建成功')
        showModal.value = false
        listRefresh?.()
      }
    }

    const handleDelete = (record: any) => {
      Modal.confirm({
        title: '确认删除',
        content: `确定要删除分类「${record.name}」吗？`,
        onOk: async () => {
          const res = await adminDeleteCategory(record.id)
          if (res.success) {
            message.success('已删除')
            listRefresh?.()
          }
        }
      })
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-category-list',
      title: '分类管理',
      className: 'admin-share-category',
      requestURL: '/admin/share/category/list',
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
            customRender: ({ record }: any) => (
              <>
                <Button size="small" onClick={() => handleEdit(record)}>编辑</Button>
                <Button size="small" danger onClick={() => handleDelete(record)}>删除</Button>
              </>
            )
          }
        ]
      }
    } as any)
    listRefresh = refresh

    return () => (
      <div>
        <div class="admin-share-category__header">
          <Button type="primary" onClick={handleAdd}>+ 新增分类</Button>
        </div>
        <Table />

        <Modal
          v-model={[showModal.value, 'visible']}
          title={editing.value ? '编辑分类' : '新增分类'}
          onOk={handleSave}
        >
          <Form layout="vertical">
            <Form.Item label="名称">
              <Input v-model={form.value.name} placeholder="如：电影" />
            </Form.Item>
            <Form.Item label="Slug">
              <Input v-model={form.value.slug} placeholder="如：movie" />
            </Form.Item>
            <Form.Item label="图标">
              <Input v-model={form.value.icon} placeholder="icon-park 图标名" />
            </Form.Item>
            <Form.Item label="排序">
              <Input v-model={form.value.order} type="number" />
            </Form.Item>
            <Form.Item label="描述">
              <Input v-model={form.value.description} type="textarea" />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    )
  }
})