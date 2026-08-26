/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent } from 'vue'
import { Tag } from '@pkg/ui'
import { useSearchTable, useTableAction } from '@pkg/core'
import { useShareStore } from '@/store/share'
import { adminRemoveShare, adminRestoreShare } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'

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

const SOURCE_TYPE_LABEL: Record<string, { label: string; color: string }> = {
  manual: { label: '手动', color: 'blue' },
  crawl: { label: '爬取', color: 'purple' }
}

export default defineComponent({
  name: 'AdminShareList',
  setup() {
    const store = useShareStore()

    const handleRemove = async (record: any) => {
      await adminRemoveShare(record.id)
      refresh()
    }

    const handleRestore = async (record: any) => {
      await adminRestoreShare(record.id)
      refresh()
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-list',
      title: '分享管理',
      className: 'admin-share-list',
      requestURL: '/api/admin/share/list',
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
          },
          {
            key: 'sourceType',
            label: '来源类型',
            type: 'select',
            fixed: false,
            flex: 2,
            config: {
              options: [
                { value: 'all', label: '全部' },
                { value: 'manual', label: '手动发布' },
                { value: 'crawl', label: '网盘爬取' }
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
        status: params.status !== undefined ? Number(params.status) : undefined,
        sourceType: params.sourceType || 'all'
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
          {
            dataIndex: 'sourceType',
            title: '来源',
            width: 80,
            customRender: ({ text }: any) => {
              const conf = SOURCE_TYPE_LABEL[text] || { label: text || '-', color: 'default' }
              return <Tag color={conf.color}>{conf.label}</Tag>
            }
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
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  record.status === 0
                    ? { title: '下架', type: 'danger', onClick: () => handleRemove(record) }
                    : { title: '恢复', type: 'default', onClick: () => handleRestore(record) }
                ]
              })
          }
        ]
      }
    } as any)

    // 预加载分类用于列渲染
    store.fetchCategories()

    return () => <Table />
  }
})
