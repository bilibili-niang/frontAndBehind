/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent } from 'vue'
import { Tag, message } from '@pkg/ui'
import { useSearchTable, useTableAction } from '@pkg/core'
import { useShareStore } from '@/store/share'
import { adminRemoveShare, adminRestoreShare, adminLinkCheck } from '@/api/share'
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

/** 链接健康状态常量（与后端 LINK_STATUS 一致） */
const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3
} as const

const LINK_STATUS_LABEL: Record<number, { label: string; color: string }> = {
  [LINK_STATUS.UNCHECKED]: { label: '未检测', color: 'default' },
  [LINK_STATUS.VALID]: { label: '有效', color: 'green' },
  [LINK_STATUS.INVALID]: { label: '失效', color: 'red' },
  [LINK_STATUS.ERROR]: { label: '异常', color: 'orange' }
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

    const handleLinkCheck = async (record: any) => {
      try {
        const res = await adminLinkCheck({ ids: [record.id] })
        if (res?.data) {
          const { valid, invalid, error } = res.data
          message.success(`检测完成：有效 ${valid} / 失效 ${invalid} / 异常 ${error}`)
          refresh()
        }
      } catch {
        message.error('检测失败')
      }
    }

    const handleBatchLinkCheck = async () => {
      try {
        const res = await adminLinkCheck({ scope: 'pending', limit: 20 })
        if (res?.data) {
          const { total, valid, invalid, error } = res.data
          message.success(`检测完成：有效 ${valid} / 失效 ${invalid} / 异常 ${error}，共 ${total} 条`)
          refresh()
        }
      } catch {
        message.error('批量检测失败')
      }
    }

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-list',
      title: '分享管理',
      className: 'admin-share-list',
      requestURL: '/api/admin/share/list',
      toolbar: {
        list: [
          {
            title: '批量检测链接',
            type: 'default',
            onClick: handleBatchLinkCheck
          }
        ]
      },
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
            key: 'linkStatus',
            label: '链接状态',
            type: 'select',
            fixed: false,
            flex: 2,
            config: {
              options: [
                { value: 0, label: '未检测' },
                { value: 1, label: '有效' },
                { value: 2, label: '失效' },
                { value: 3, label: '异常' }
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
        linkStatus: params.linkStatus !== undefined ? Number(params.linkStatus) : undefined,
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
            dataIndex: 'linkStatus',
            title: '链接状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = LINK_STATUS_LABEL[text as number]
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
            width: 160,
            fixed: 'right',
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  { title: '检测', type: 'primary', onClick: () => handleLinkCheck(record) },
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
