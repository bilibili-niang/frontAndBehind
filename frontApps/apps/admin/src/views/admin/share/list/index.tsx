/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */
// @ts-nocheck - 临时方案：SearchTable/UI 组件 props 类型不完整（4 处 TS2322 报错），统一在 ui 库重构时再放开

import { defineComponent } from 'vue'
import { Button, Tag, message } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'
import { useShareStore } from '@/store/share'
import { adminRemoveShare, adminRestoreShare } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '分享管理',
  icon: 'List',
  order: 1,
  requiresAuth: true,
  permission: 'share:manage'
}

const STATUS_LABEL: Record<number, { label: string; color: string }> = {
  0: { label: '上架', color: 'green' },
  1: { label: '已下架', color: 'orange' },
  2: { label: '已删除', color: 'red' }
}

export default defineComponent({
  name: 'AdminShareList',
  setup() {
    const store = useShareStore()

    const handleRemove = async (record: any) => {
      const res = await adminRemoveShare(record.id)
      if (res.success) {
        message.success('已强制下架')
        refresh()
      }
    }

    const handleRestore = async (record: any) => {
      const res = await adminRestoreShare(record.id)
      if (res.success) {
        message.success('已恢复')
        refresh()
      }
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-list',
      title: '分享管理',
      className: 'admin-share-list',
      requestURL: '/admin/share/list',
      filter: {
        list: [
          { key: 'keyword', label: '标题', type: 'input', fixed: false, flex: 4 },
          {
            key: 'platform',
            label: '平台',
            type: 'select',
            fixed: false,
            flex: 2,
            config: {
              options: [
                { value: 'ALIYUN', label: '阿里云盘' },
                { value: 'QUARK', label: '夸克' },
                { value: 'BAIDU', label: '百度网盘' },
                { value: 'XUNLEI', label: '迅雷' },
                { value: 'OTHER', label: '其他' }
              ]
            }
          },
          {
            key: 'status',
            label: '状态',
            type: 'select',
            fixed: false,
            flex: 2,
            config: {
              options: [
                { value: 0, label: '上架' },
                { value: 1, label: '已下架' },
                { value: 2, label: '已删除' }
              ]
            }
          }
        ]
      },
      onInterceptRequest: (params) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword,
        platform: params.platform,
        status: params.status !== undefined ? Number(params.status) : undefined
      }),
      table: {
        columns: [
          { dataIndex: 'title', title: '标题', minWidth: 200 },
          {
            dataIndex: 'platform',
            title: '平台',
            width: 100,
            customRender: ({ text }: any) => <Tag color="blue">{text}</Tag>
          },
          {
            dataIndex: 'categoryId',
            title: '分类',
            width: 100,
            customRender: ({ text }: any) => store.categories.find((c: any) => c.id === text)?.name || '-'
          },
          { dataIndex: 'viewCount', title: '浏览', width: 80 },
          { dataIndex: 'favoriteCount', title: '收藏', width: 80 },
          { dataIndex: 'likeCount', title: '点赞', width: 80 },
          { dataIndex: 'commentCount', title: '评论', width: 80 },
          { dataIndex: 'reportCount', title: '举报', width: 80 },
          {
            dataIndex: 'status',
            title: '状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = STATUS_LABEL[text as number]
              return conf ? <Tag color={conf.color}>{conf.label}</Tag> : '-'
            }
          },
          {
            dataIndex: 'createdAt',
            title: '发布时间',
            width: 160,
            customRender: ({ text }: any) => new Date(text).toLocaleString()
          },
          {
            dataIndex: 'actions',
            title: '操作',
            width: 120,
            fixed: 'right',
            customRender: ({ record }: any) => (
              record.status === 0
                ? <Button size="small" danger onClick={() => handleRemove(record)}>下架</Button>
                : <Button size="small" type="primary" onClick={() => handleRestore(record)}>恢复</Button>
            )
          }
        ]
      }
    } as any)

    // 预加载分类用于列渲染
    store.fetchCategories()

    return () => <Table />
  }
})