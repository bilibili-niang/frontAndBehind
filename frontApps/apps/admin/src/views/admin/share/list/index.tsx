/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent, onBeforeUnmount } from 'vue'
import { Button, Tag, message } from '@pkg/ui'
import { useModal, useSearchTable, useTableAction } from '@pkg/core'
import { useShareStore } from '@/store/share'
import { realtimeClient, type RealtimeEvent } from '@/services/realtimeClient'
import {
  adminGetShareDetail,
  adminRemoveShare,
  adminRestoreShare,
  adminLinkCheck,
  type LinkCheckParams,
  type LinkCheckProgress,
  type LinkCheckSummary,
  type ShareItem
} from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import { useCopy } from '@/composables/useCopy'
import { SHARE_STATUS, LINK_STATUS, SHARE_SOURCE_TYPE, SHARE_STATUS_TAG_LABEL, LINK_STATUS_TAG_LABEL, SOURCE_TYPE_TAG_LABEL, PLATFORM_LABELS } from '@/constants/share'
import ShareDetailModal from './components/ShareDetailModal'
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
    const { copy } = useCopy()

    const handleRemove = async (record: any) => {
      await adminRemoveShare(record.id)
      refresh()
    }

    const handleRestore = async (record: any) => {
      await adminRestoreShare(record.id)
      refresh()
    }

    const handleViewDetail = async (record: ShareItem) => {
      try {
        const res = await adminGetShareDetail(record.id)
        if (!res?.isSuccess()) {
          message.error('获取详情失败')
          return
        }
        const detail = res.getData()
        if (!detail) {
          message.error('获取详情失败')
          return
        }
        let modal: { close?: () => void } | null = null
        modal = useModal({
          title: '资源详情',
          width: 760,
          rootClassName: 'admin-share-detail-modal',
          content: () => <ShareDetailModal detail={detail} categories={store.categories} />,
          actions: () => (
            <>
              {detail.url && (
                <Button type="primary" onClick={() => window.open(detail.url, '_blank', 'noopener')}>
                  打开网盘链接
                </Button>
              )}
              {detail.url && <Button onClick={() => copy(detail.url)}>复制链接</Button>}
              <Button
                onClick={() => {
                  modal?.close?.()
                  handleLinkCheck(record)
                }}
              >
                检测此链接
              </Button>
              <Button onClick={() => modal?.close?.()}>关闭</Button>
            </>
          )
        })
      } catch {
        message.error('获取详情失败')
      }
    }

    const LINK_CHECK_MSG_KEY = 'admin-share-link-check'

    let linkCheckActive = false
    let linkCheckUnsubs: Array<() => void> = []
    let linkCheckTimeoutTimer: ReturnType<typeof setTimeout> | null = null

    const teardownLinkCheck = (closeToast: boolean) => {
      linkCheckUnsubs.forEach(unsub => unsub())
      linkCheckUnsubs = []
      if (linkCheckTimeoutTimer) clearTimeout(linkCheckTimeoutTimer)
      linkCheckTimeoutTimer = null
      if (closeToast) message.destroy(LINK_CHECK_MSG_KEY)
      linkCheckActive = false
    }

    // 离开页面时退订；服务端任务继续跑完并写库，结果在列表里可见
    onBeforeUnmount(() => teardownLinkCheck(true))

    /**
     * 触发链接检测（单条/批量共用）：HTTP 只换回 jobId 并立即返回，
     * 逐条进度经 WS 推送（share:link-check:{jobId}:progress/finished）
     */
    const startLinkCheck = async (params: LinkCheckParams) => {
      if (linkCheckActive) {
        message.warning('已有链接检测任务进行中，请等待完成')
        return
      }
      linkCheckActive = true
      try {
        const res = await adminLinkCheck(params)
        const start = res?.getData()
        if (!start?.jobId) {
          message.info('没有待检测的链接')
          linkCheckActive = false
          return
        }
        message.loading({ key: LINK_CHECK_MSG_KEY, content: `链接检测中 0/${start.total}…`, duration: 0 })
        // 安全超时：事件总线无重放，WS 断线期间的事件会丢失；超时则解除占用，
        // 服务端任务继续跑完并写库，结果稍后刷新列表可见
        linkCheckTimeoutTimer = setTimeout(() => {
          teardownLinkCheck(true)
          message.info('检测耗时较长，已转入后台继续执行，结果请稍后刷新列表查看')
        }, start.total * 15_000 + 30_000)
        linkCheckUnsubs = [
          realtimeClient.subscribe(
            `share:link-check:${start.jobId}:progress`,
            (event: RealtimeEvent<LinkCheckProgress>) => {
              const p = event.data
              message.loading({
                key: LINK_CHECK_MSG_KEY,
                content: `链接检测中 ${p.current}/${p.total}（有效 ${p.summary.valid} / 失效 ${p.summary.invalid} / 异常 ${p.summary.error}）…`,
                duration: 0
              })
            }
          ),
          realtimeClient.subscribe(
            `share:link-check:${start.jobId}:finished`,
            (event: RealtimeEvent<LinkCheckSummary>) => {
              const s = event.data
              teardownLinkCheck(false)
              message.success({
                key: LINK_CHECK_MSG_KEY,
                content: `检测完成：有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}，共 ${s.total} 条`,
                duration: 5
              })
              refresh()
            }
          )
        ]
      } catch (err: any) {
        message.error(err?.message || '触发检测失败')
        linkCheckActive = false
      }
    }

    const handleLinkCheck = (record: any) => startLinkCheck({ ids: [record.id] })

    const handleBatchLinkCheck = () => startLinkCheck({ scope: 'pending', limit: 20 })

    const { Table, refresh } = useSearchTable({
      key: 'admin-share-list',
      title: '分享管理',
      className: 'admin-share-list',
      requestURL: '/api/admin/share/list',
      toolbar: <Button onClick={handleBatchLinkCheck}>批量检测链接</Button>,
      filter: {
        list: [
          { key: 'keyword', label: '标题', type: 'input', fixed: true, flex: 4, minWidth: 220 },
          {
            key: 'platform',
            label: '平台',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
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
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: {
              options: [
                { value: SHARE_STATUS.ONLINE, label: '上架' },
                { value: SHARE_STATUS.OFFLINE, label: '已下架' },
                { value: SHARE_STATUS.DELETED, label: '已删除' }
              ]
            }
          },
          {
            key: 'linkStatus',
            label: '链接状态',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: {
              options: [
                { value: LINK_STATUS.UNCHECKED, label: '未检测' },
                { value: LINK_STATUS.VALID, label: '有效' },
                { value: LINK_STATUS.INVALID, label: '失效' },
                { value: LINK_STATUS.ERROR, label: '异常' }
              ]
            }
          },
          {
            key: 'sourceType',
            label: '来源类型',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: {
              options: [
                { value: 'all', label: '全部' },
                { value: SHARE_SOURCE_TYPE.MANUAL, label: '手动发布' },
                { value: SHARE_SOURCE_TYPE.CRAWL, label: '网盘爬取' }
              ]
            }
          }
        ]
      },
      onInterceptRequest: (params) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword,
        platform: params.platform || undefined,
        status: params.status !== undefined && params.status !== null && params.status !== ''
          ? Number(params.status)
          : undefined,
        linkStatus: params.linkStatus !== undefined && params.linkStatus !== null && params.linkStatus !== ''
          ? Number(params.linkStatus)
          : undefined,
        sourceType: params.sourceType || undefined
      }),
      table: {
        columns: [
          { dataIndex: 'title', title: '标题', minWidth: 200 },
          {
            dataIndex: 'platform',
            title: '平台',
            width: 100,
            customRender: ({ text }: any) => (
              <Tag color="blue">{PLATFORM_LABELS[text as string] || text || '-'}</Tag>
            )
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
              const conf = SOURCE_TYPE_TAG_LABEL[text] || { label: text || '-', color: 'default' }
              return <Tag color={conf.color}>{conf.label}</Tag>
            }
          },
          { dataIndex: 'viewCount', title: '浏览', width: 80 },
          {
            dataIndex: 'status',
            title: '状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = SHARE_STATUS_TAG_LABEL[text as number]
              return conf ? <Tag color={conf.color}>{conf.label}</Tag> : '-'
            }
          },
          {
            dataIndex: 'linkStatus',
            title: '链接状态',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = LINK_STATUS_TAG_LABEL[text as number]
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
            width: 260,
            fixed: 'right',
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  { title: '详情', type: 'default', onClick: () => handleViewDetail(record) },
                  { title: '检测', type: 'primary', onClick: () => handleLinkCheck(record) },
                  ...(record.status === SHARE_STATUS.ONLINE
                    ? [{ title: '下架', type: 'danger', onClick: () => handleRemove(record) }]
                    : record.status === SHARE_STATUS.OFFLINE
                      ? [{ title: '恢复', type: 'default', onClick: () => handleRestore(record) }]
                      : [])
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
