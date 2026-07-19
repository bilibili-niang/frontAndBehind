/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable - CLAUDE.md §8.3 缺口）
 */

import { defineComponent, onMounted, ref } from 'vue'
import { Button, Select, Input, Modal, message, Tag, Spin } from '@pkg/ui'
import { useShareStore } from '@/store/share'
import { adminListShares, adminRemoveShare, adminRestoreShare } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '分享管理',
  icon: 'List',
  order: 1,
  requiresAuth: true,
  permission: 'share:manage'
}

export default defineComponent({
  name: 'AdminShareList',
  setup() {
    const store = useShareStore()
    const keyword = ref('')
    const platform = ref<string | undefined>()
    const status = ref<number | undefined>()
    const list = ref<any[]>([])
    const total = ref(0)
    const current = ref(1)
    const size = ref(20)
    const loading = ref(false)

    const PLATFORMS = [
      { value: 'ALIYUN', label: '阿里云盘' },
      { value: 'QUARK', label: '夸克' },
      { value: 'BAIDU', label: '百度网盘' },
      { value: 'XUNLEI', label: '迅雷' },
      { value: 'OTHER', label: '其他' }
    ]

    const STATUS_OPTIONS = [
      { value: 0, label: '上架', color: 'green' },
      { value: 1, label: '已下架', color: 'orange' },
      { value: 2, label: '已删除', color: 'red' }
    ]

    const loadData = async () => {
      loading.value = true
      try {
        const res = await adminListShares({
          keyword: keyword.value || undefined,
          platform: platform.value,
          status: status.value,
          current: current.value,
          size: size.value
        })
        if (res.success) {
          list.value = res.data.records
          total.value = res.data.total
          current.value = res.data.current
          size.value = res.data.size
        }
      } finally {
        loading.value = false
      }
    }

    onMounted(async () => {
      await Promise.all([store.fetchCategories(), loadData()])
    })

    const handleSearch = () => {
      current.value = 1
      loadData()
    }

    const handleRemove = async (item: any) => {
      Modal.confirm({
        title: '确认强制下架',
        content: `确定要下架「${item.title}」吗？`,
        onOk: async () => {
          const res = await adminRemoveShare(item.id)
          if (res.success) {
            message.success('已下架')
            loadData()
          }
        }
      })
    }

    const handleRestore = async (item: any) => {
      const res = await adminRestoreShare(item.id)
      if (res.success) {
        message.success('已恢复')
        loadData()
      }
    }

    const totalPages = () => Math.ceil(total.value / size.value)

    return () => (
      <div class="admin-share-list">
        <div class="admin-share-list__filters">
          <Input
            v-model={keyword.value}
            placeholder="标题关键词"
            style={{ width: '240px' }}
            onPressEnter={handleSearch}
          />
          <Select
            v-model={platform.value}
            placeholder="平台"
            allowClear
            options={PLATFORMS}
            style={{ width: '160px' }}
          />
          <Select
            v-model={status.value}
            placeholder="状态"
            allowClear
            options={STATUS_OPTIONS}
            style={{ width: '120px' }}
          />
          <Button type="primary" onClick={handleSearch}>搜索</Button>
        </div>

        <Spin spinning={loading.value}>
          <table class="admin-share-list__table">
            <thead>
              <tr>
                <th>ID</th>
                <th>标题</th>
                <th>平台</th>
                <th>分类</th>
                <th>发布者</th>
                <th>状态</th>
                <th>浏览</th>
                <th>收藏</th>
                <th>点赞</th>
                <th>评论</th>
                <th>举报</th>
                <th>发布时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {list.value.map(item => {
                const statusOpt = STATUS_OPTIONS.find(s => s.value === item.status)
                const category = store.categories.find(c => c.id === item.categoryId)
                return (
                  <tr key={item.id}>
                    <td>{item.id.slice(0, 8)}</td>
                    <td>{item.title}</td>
                    <td>{item.platform}</td>
                    <td>{category?.name || '-'}</td>
                    <td>{item.userId.slice(0, 8)}</td>
                    <td>
                      <Tag color={statusOpt?.color}>{statusOpt?.label}</Tag>
                    </td>
                    <td>{item.viewCount}</td>
                    <td>{item.favoriteCount}</td>
                    <td>{item.likeCount}</td>
                    <td>{item.commentCount}</td>
                    <td>{item.reportCount}</td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                    <td>
                      {item.status === 0
                        ? <Button size="small" danger onClick={() => handleRemove(item)}>下架</Button>
                        : <Button size="small" type="primary" onClick={() => handleRestore(item)}>恢复</Button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <div class="admin-share-list__pagination">
            <span>共 {total.value} 条</span>
            <Button
              disabled={current.value <= 1}
              onClick={() => { current.value--; loadData() }}
            >上一页</Button>
            <span>{current.value} / {totalPages()}</span>
            <Button
              disabled={current.value >= totalPages()}
              onClick={() => { current.value++; loadData() }}
            >下一页</Button>
          </div>
        </Spin>
      </div>
    )
  }
})