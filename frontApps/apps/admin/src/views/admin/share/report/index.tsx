/**
 * Admin Share Report Queue
 *
 * Story: 5.5-report-queue
 */

import { defineComponent, onMounted, ref } from 'vue'
import { Button, Select, Spin, Tag } from '@pkg/ui'
import { adminPendingReports, adminHandleReport } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '举报队列',
  icon: 'Warning',
  order: 4,
  requiresAuth: true,
  permission: 'share:manage'
}

const REASON_LABELS = ['色情', '广告', '侵权', '其他']
const STATUS_LABELS = ['待处理', '已处理', '已忽略']

export default defineComponent({
  name: 'AdminShareReport',
  setup() {
    const list = ref<any[]>([])
    const total = ref(0)
    const current = ref(1)
    const size = ref(20)
    const loading = ref(false)
    const statusFilter = ref<number>(0)

    const loadData = async () => {
      loading.value = true
      try {
        const res = await adminPendingReports({ current: current.value, size: size.value })
        if (res.success) {
          list.value = res.data.records
          total.value = res.data.total
        }
      } finally {
        loading.value = false
      }
    }

    onMounted(loadData)

    const handleAction = async (item: any, action: 'handled' | 'ignored') => {
      const res = await adminHandleReport(item.id, action)
      if (res.success) {
        loadData()
      }
    }

    const totalPages = () => Math.ceil(total.value / size.value)

    return () => (
      <div class="admin-share-report">
        <h2>举报队列（{total.value}）</h2>

        <Spin spinning={loading.value}>
          <table class="admin-share-report__table">
            <thead>
              <tr>
                <th>分享 ID</th>
                <th>举报人</th>
                <th>原因</th>
                <th>说明</th>
                <th>状态</th>
                <th>举报时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {list.value.map(item => (
                <tr key={item.id}>
                  <td><code>{item.shareId.slice(0, 8)}</code></td>
                  <td><code>{item.userId.slice(0, 8)}</code></td>
                  <td><Tag color="orange">{REASON_LABELS[item.reason]}</Tag></td>
                  <td>{item.description || '-'}</td>
                  <td><Tag>{STATUS_LABELS[item.status]}</Tag></td>
                  <td>{new Date(item.createdAt).toLocaleString()}</td>
                  <td>
                    <Button size="small" type="primary" onClick={() => handleAction(item, 'handled')}>
                      已处理
                    </Button>
                    <Button size="small" onClick={() => handleAction(item, 'ignored')}>
                      忽略
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div class="admin-share-report__pagination">
            <Button disabled={current.value <= 1} onClick={() => { current.value--; loadData() }}>上一页</Button>
            <span>{current.value} / {totalPages()}</span>
            <Button disabled={current.value >= totalPages()} onClick={() => { current.value++; loadData() }}>下一页</Button>
          </div>
        </Spin>
      </div>
    )
  }
})