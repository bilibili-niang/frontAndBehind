/**
 * Admin Share Category Management
 *
 * Story: 5.3-category-management
 */

import { defineComponent, onMounted, ref } from 'vue'
import { Button, Input, Modal, Form, message, Spin } from '@pkg/ui'
import { useShareStore } from '@/store/share'
import {
  adminCreateCategory, adminUpdateCategory, adminDeleteCategory
} from '@/api/share'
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
    const store = useShareStore()
    const showModal = ref(false)
    const editing = ref<any>(null)
    const form = ref({ name: '', slug: '', icon: '', order: 0, description: '' })
    const loading = ref(false)

    onMounted(() => store.fetchCategories())

    const handleAdd = () => {
      editing.value = null
      form.value = { name: '', slug: '', icon: '', order: 0, description: '' }
      showModal.value = true
    }

    const handleEdit = (item: any) => {
      editing.value = item
      form.value = { ...item }
      showModal.value = true
    }

    const handleSave = async () => {
      loading.value = true
      try {
        const res = editing.value
          ? await adminUpdateCategory(editing.value.id, form.value)
          : await adminCreateCategory(form.value)
        if (res.success) {
          showModal.value = false
          await store.fetchCategories()
        }
      } finally {
        loading.value = false
      }
    }

    const handleDelete = (item: any) => {
      Modal.confirm({
        title: '确认删除',
        content: `确定要删除分类「${item.name}」吗？`,
        onOk: async () => {
          const res = await adminDeleteCategory(item.id)
          if (res.success) await store.fetchCategories()
        }
      })
    }

    return () => (
      <div class="admin-share-category">
        <div class="admin-share-category__header">
          <h2>分类管理</h2>
          <Button type="primary" onClick={handleAdd}>+ 新增分类</Button>
        </div>

        <Spin spinning={loading.value}>
          <table class="admin-share-category__table">
            <thead>
              <tr>
                <th>图标</th>
                <th>名称</th>
                <th>Slug</th>
                <th>排序</th>
                <th>描述</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {store.categories.map(c => (
                <tr key={c.id}>
                  <td>{c.icon}</td>
                  <td>{c.name}</td>
                  <td><code>{c.slug}</code></td>
                  <td>{c.order}</td>
                  <td>{c.description || '-'}</td>
                  <td>
                    <Button size="small" onClick={() => handleEdit(c)}>编辑</Button>
                    <Button size="small" danger onClick={() => handleDelete(c)}>删除</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Spin>

        <Modal v-model={[showModal.value, 'visible']} title={editing.value ? '编辑分类' : '新增分类'} onOk={handleSave}>
          <Form layout="vertical">
            <Form.Item label="名称">
              <Input v-model={form.value.name} />
            </Form.Item>
            <Form.Item label="Slug">
              <Input v-model={form.value.slug} placeholder="url-friendly" />
            </Form.Item>
            <Form.Item label="图标">
              <Input v-model={form.value.icon} placeholder="icon-park 名称" />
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