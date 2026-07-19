/**
 * Admin Share Comment Management
 *
 * Story: 5.6-comment-management
 */

import { defineComponent, onMounted, ref } from 'vue'
import { Button, Spin, Modal, message } from '@pkg/ui'
import request from '@/api/request'
import { reqResolve } from '@pkg/utils/src/requestResponseProcess'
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
    const list = ref<any[]>([])
    const total = ref(0)
    const current = ref(1)
    const size = ref(20)
    const loading = ref(false)

    const loadData = async () => {
      loading.value = true
      try {
        // 复用列表接口，遍历各分享拉评论 - 简化版：仅展示最近评论
        const res = await reqResolve(request.get('/share/comment/list/recent', {
          params: { current: current.value, size: size.value }
        })).reqToast({ showSuccess: false })
        if (res.success) {
          list.value = res.data.records
          total.value = res.data.total
        }
      } catch (e) {
        // 接口不存在时静默
      } finally {
        loading.value = false
      }
    }

    onMounted(loadData)

    const handleDelete = (item: any) => {
      Modal.confirm({
        title: '确认删除',
        content: `确定要删除此评论吗？`,
        onOk: async () => {
          const res = await reqResolve(request.delete(`/share/comment/delete/${item.id}`)).reqToast({ successMsg: '已删除' })
          if (res.success) loadData()
        }
      })
    }

    return () => (
      <div class="admin-share-comment">
        <h2>评论管理（{total.value}）</h2>

        <Spin spinning={loading.value}>
          <div class="admin-share-comment__list">
            {list.value.length === 0
              ? <div class="admin-share-comment__empty">暂无评论（需后端提供 list/recent 接口）</div>
              : list.value.map(item => (
                  <div key={item.id} class="admin-share-comment__item">
                    <div class="admin-share-comment__meta">
                      <code>{item.userId?.slice(0, 8)}</code>
                      <span>{new Date(item.createdAt).toLocaleString()}</span>
                    </div>
                    <div class="admin-share-comment__content">{item.content}</div>
                    <Button size="small" danger onClick={() => handleDelete(item)}>删除</Button>
                  </div>
                ))}
          </div>
        </Spin>
      </div>
    )
  }
})