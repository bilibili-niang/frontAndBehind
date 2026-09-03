/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent } from 'vue'
import { Button, Tag, message } from '@pkg/ui'
import { useModal, useSearchTable, useTableAction } from '@pkg/core'
import { useShareStore } from '@/store/share'
import { adminGetShareDetail, adminRemoveShare, adminRestoreShare, adminLinkCheck, type ShareItem } from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import { SHARE_STATUS, LINK_STATUS, SHARE_SOURCE_TYPE } from '@/constants/share'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '分享管理',
  icon: 'List',
  order: 1,
  requiresAuth: true,
  permission: 'share:manage'
}

const STATUS_LABEL: Record<number, { label: string; color: string }> = {
  [SHARE_STATUS.ONLINE]: { label: '上架', color: 'green' },
  [SHARE_STATUS.OFFLINE]: { label: '已下架', color: 'orange' },
  [SHARE_STATUS.DELETED]: { label: '已删除', color: 'red' }
}

const SOURCE_TYPE_LABEL: Record<string, { label: string; color: string }> = {
  manual: { label: '手动', color: 'blue' },
  crawl: { label: '爬取', color: 'purple' }
}

const LINK_STATUS_LABEL: Record<number, { label: string; color: string }> = {
  [LINK_STATUS.UNCHECKED]: { label: '未检测', color: 'default' },
  [LINK_STATUS.VALID]: { label: '有效', color: 'green' },
  [LINK_STATUS.INVALID]: { label: '失效', color: 'red' },
  [LINK_STATUS.ERROR]: { label: '异常', color: 'orange' }
}

const PLATFORM_LABEL: Record<string, string> = {
  ALIYUN: '阿里云盘',
  QUARK: '夸克',
  BAIDU: '百度网盘',
  XUNLEI: '迅雷',
  PAN_115: '115',
  LANZOU: '蓝奏云',
  PAN_123: '123 盘',
  ONEDRIVE: 'OneDrive',
  GOOGLE: 'GDrive',
  OTHER: '其他'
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
        const renderItem = (label: string, value: any) => (
          <div class="admin-share-detail__item">
            <span class="admin-share-detail__label">{label}</span>
            <span class="admin-share-detail__value">{value || '-'}</span>
          </div>
        )
        const tmdb = detail.tmdbMeta
        modal = useModal({
          title: '资源详情',
          width: 760,
          rootClassName: 'admin-share-detail-modal',
          content: () => (
            <div class="admin-share-detail">
                <section class="admin-share-detail__section">
                  <h4>基础信息</h4>
                  {renderItem('标题', detail.title)}
                  {renderItem('平台', PLATFORM_LABEL[detail.platform] || detail.platform)}
                {renderItem('分类', store.categories.find((item: any) => item.id === detail.categoryId)?.name)}
                {renderItem('来源类型', SOURCE_TYPE_LABEL[detail.sourceType]?.label || detail.sourceType)}
                {renderItem('浏览次数', detail.viewCount)}
                {renderItem('发布时间', detail.createdAt ? new Date(detail.createdAt).toLocaleString() : '-')}
              </section>
              <section class="admin-share-detail__section">
                <h4>链接信息</h4>
                {renderItem('网盘地址', detail.url)}
                {renderItem('提取码', detail.extractCode)}
                {renderItem('链接状态', LINK_STATUS_LABEL[detail.linkStatus]?.label)}
                {renderItem('检测时间', detail.linkCheckedAt ? new Date(detail.linkCheckedAt).toLocaleString() : '-')}
                {renderItem('检测原因', detail.linkCheckReason)}
              </section>
              {tmdb && (
                <section class="admin-share-detail__section">
                  <h4>影视信息（TMDB）</h4>
                  {renderItem('标题', tmdb.title)}
                  {renderItem('原始标题', tmdb.originalTitle)}
                  {renderItem('类型', tmdb.mediaType === 'tv' ? '剧集' : '电影')}
                  {renderItem('年份', tmdb.year)}
                  {renderItem('上映日期', tmdb.releaseDate)}
                  {renderItem('评分', tmdb.voteAverage)}
                  {renderItem(
                    '类型标签',
                    Array.isArray(tmdb.genres) && tmdb.genres.length > 0 ? tmdb.genres.join(' / ') : ''
                  )}
                  {renderItem('剧情简介', tmdb.overview)}
                  {renderItem(
                    '海报',
                    tmdb.posterPath ? (
                      <img
                        class="admin-share-detail__poster"
                        src={`https://image.tmdb.org/t/p/w185${tmdb.posterPath}`}
                        alt={`${tmdb.title} 海报`}
                      />
                    ) : ''
                  )}
                  {renderItem('TMDB ID', tmdb.tmdbId)}
                  {renderItem('是否匹配', tmdb.notFound ? '未匹配' : '已匹配')}
                </section>
              )}
              <section class="admin-share-detail__section">
                <h4>爬取来源</h4>
                {renderItem('搜索关键词', detail.searchQuery)}
                {renderItem('来源地址', detail.source)}
                {renderItem('关联任务', detail.taskId)}
                {renderItem('URL Hash', detail.urlHash)}
              </section>
            </div>
          ),
          actions: () => <Button onClick={() => modal?.close?.()}>关闭</Button>
        })
      } catch {
        message.error('获取详情失败')
      }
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
          { key: 'keyword', label: '标题', type: 'input', fixed: true, flex: 4, minWidth: 220 },
          {
            key: 'platform',
            label: '平台',
            type: 'select',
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
              <Tag color="blue">{PLATFORM_LABEL[text as string] || text || '-'}</Tag>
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
