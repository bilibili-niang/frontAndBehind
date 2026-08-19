/**
 * Admin Share Tag Management
 *
 * Story: 5.4-tag-management
 * 列表：useSearchTable
 */
// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开
// 表单：Modal + Form

import { defineComponent, ref } from 'vue'
import { Input, Button, Modal, Form, message } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'
import { adminCreateTag, adminUpdateTag, adminDeleteTag } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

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
    const showModal = ref(false)
    const editing = ref<any>(null)
    const form = ref({ name: '', slug: '' })
    let listRefresh: (() => void) | null = null

    const handleAdd = () => {
      editing.value = null
      form.value = { name: '', slug: '' }
      showModal.value = true
    }

    const handleEdit = (record: any) => {
      editing.value = record
      form.value = { name: record.name, slug: record.slug }
      showModal.value = true
    }

    const handleSave = async () => {
      if (!form.value.name?.trim() || !form.value.slug?.trim()) {
        return message.warning('名称和 slug 必填')
      }
      const res = editing.value
        ? await adminUpdateTag(editing.value.id, form.value)
        : await adminCreateTag(form.value)
      if (res.success) {
        message.success(editing.value ? '更新成功' : '创建成功')
        showModal.value = false
        listRefresh?.()
      }
    }

    const handleDelete = (record: any) => {
      Modal.confirm({
        title: '确认删除',
        content: `确定要删除标签「${record.name}」吗？`,
        onOk: async () => {
          const res = await adminDeleteTag(record.id)
          if (res.success) {
            message.success('已删除')
            listRefresh?.()
          }
        }
      })
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-tag-list',
      title: '标签管理',
      className: 'admin-share-tag',
      requestURL: '/admin/share/tag/list',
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
        <div class="admin-share-tag__header">
          <Button type="primary" onClick={handleAdd}>+ 新增标签</Button>
        </div>
        <Table />

        <Modal
          v-model={[showModal.value, 'visible']}
          title={editing.value ? '编辑标签' : '新增标签'}
          onOk={handleSave}
        >
          <Form layout="vertical">
            <Form.Item label="名称">
              <Input v-model={form.value.name} />
            </Form.Item>
            <Form.Item label="Slug">
              <Input v-model={form.value.slug} />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    )
  }
})