/**
 * Admin Share Tag Management
 *
 * Story: 5.4-tag-management
 */

import { defineComponent, onMounted, ref } from 'vue'
import { Button, Input, Modal, Form, message, Spin } from '@pkg/ui'
import { useShareStore } from '@/store/share'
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
    const store = useShareStore()
    const showModal = ref(false)
    const editing = ref<any>(null)
    const form = ref({ name: '', slug: '' })
    const loading = ref(false)

    onMounted(() => store.fetchTags())

    const handleAdd = () => {
      editing.value = null
      form.value = { name: '', slug: '' }
      showModal.value = true
    }

    const handleEdit = (item: any) => {
      editing.value = item
      form.value = { name: item.name, slug: item.slug }
      showModal.value = true
    }

    const handleSave = async () => {
      loading.value = true
      try {
        const res = editing.value
          ? await adminUpdateTag(editing.value.id, form.value)
          : await adminCreateTag(form.value)
        if (res.success) {
          showModal.value = false
          await store.fetchTags()
        }
      } finally {
        loading.value = false
      }
    }

    const handleDelete = (item: any) => {
      Modal.confirm({
        title: '确认删除',
        content: `确定要删除标签「${item.name}」吗？`,
        onOk: async () => {
          const res = await adminDeleteTag(item.id)
          if (res.success) await store.fetchTags()
        }
      })
    }

    return () => (
      <div class="admin-share-tag">
        <div class="admin-share-tag__header">
          <h2>标签管理</h2>
          <Button type="primary" onClick={handleAdd}>+ 新增标签</Button>
        </div>

        <Spin spinning={loading.value}>
          <table class="admin-share-tag__table">
            <thead>
              <tr>
                <th>名称</th>
                <th>Slug</th>
                <th>引用次数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {store.tags.map(t => (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  <td><code>{t.slug}</code></td>
                  <td>{t.useCount}</td>
                  <td>
                    <Button size="small" onClick={() => handleEdit(t)}>编辑</Button>
                    <Button size="small" danger onClick={() => handleDelete(t)}>删除</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Spin>

        <Modal v-model={[showModal.value, 'visible']} title={editing.value ? '编辑标签' : '新增标签'} onOk={handleSave}>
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