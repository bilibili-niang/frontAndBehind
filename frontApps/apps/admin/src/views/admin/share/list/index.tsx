/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent, computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { Button, Tag, message } from '@pkg/ui'
import { useModal, useSearchTable, useTableAction } from '@pkg/core'
import { useShareStore } from '@/store/share'
import { realtimeClient, type RealtimeEvent } from '@/services/realtimeClient'
import {
  adminGetShareDetail,
  adminRemoveShare,
  adminRestoreShare,
  adminBatchShareStatus,
  adminLinkCheck,
  adminPasscodeRecover,
  adminTmdbEnrichByIds,
  getShareTagTypes,
  type LinkCheckParams,
  type LinkCheckProgress,
  type LinkCheckSummary,
  type PasscodeRecoveryProgress,
  type PasscodeRecoverySummary,
  type TmdbEnrichProgress,
  type TmdbEnrichSummary,
  type ShareItem
} from '@/api/share'
import type { RouteMeta } from '@/router/routeMeta'
import { useCopy } from '@/composables/useCopy'
import {
  SHARE_STATUS,
  SHARE_STATUS_TAG_LABEL,
  LINK_STATUS,
  LINK_STATUS_TAG_LABEL,
  SOURCE_TYPE_TAG_LABEL,
  PLATFORM_TAG_LABEL,
  PLATFORM_TAG_OPTIONS,
  SHARE_STATUS_TAG_OPTIONS,
  LINK_STATUS_TAG_OPTIONS,
  SOURCE_TYPE_TAG_OPTIONS
} from '@/constants/share'
import ShareDetailModal from './components/ShareDetailModal'
import TmdbManualMatchModal from './components/TmdbManualMatchModal'
import './index.scss'

/**
 * 提取码状态派生（判断一条资源是否需要找回提取码）。
 * 决策树（按序判定，字段全部来自列表现有数据）：
 * 1. extractCode 有值 → 已有码，无需处理
 * 2. fileTree.tree 非空 → 能拿到资源树 = 分享当前可直接访问（免码分享探测天然建树）→ 免码
 * 3. linkStatus=2 失效 → 链接已死，找码无意义
 * 4. linkStatus=1 且无树无码 → 缺码可找回（活链但被锁：需码未解锁才拿不到树）
 * 5. 其余（0 未检测 / 3 检测异常）→ 待检测，先跑链接检测再判
 * 注意 4 只是高置信候选，最终以找回任务里的空码探测诊断为准（免码/空内容分享会被自动跳过）
 */
interface CodeStatusView {
  label: string
  color: string
  /** true = 建议选中执行「找回提取码」 */
  recoverable: boolean
}

const deriveCodeStatus = (record: ShareItem): CodeStatusView => {
  if (record.extractCode) return { label: record.extractCode, color: 'success', recoverable: false }
  if (record.fileTree?.tree) return { label: '免码', color: 'default', recoverable: false }
  if (record.linkStatus === LINK_STATUS.INVALID) return { label: '失效', color: 'default', recoverable: false }
  if (record.linkStatus === LINK_STATUS.VALID) return { label: '缺码可找回', color: 'warning', recoverable: true }
  return { label: '待检测', color: 'default', recoverable: false }
}

export const routeMeta: RouteMeta = {
  title: '分享管理',
  icon: 'List',
  order: 1,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'AdminShareList',
  setup() {
    const store = useShareStore()
    const { copy } = useCopy()

    // 「类型」= 标签管理"资源分类"类型下的标签（字典式，运营可维护）。
    // resourceTagOptions 用 reactive 数组传给 Select，异步拉取后 push 仍会触发下拉更新
    const resourceTagOptions = reactive<any[]>([])
    const resourceTagIds = ref<Set<string>>(new Set())

    const loadResourceTags = async () => {
      const res = await getShareTagTypes()
      if (!res?.isSuccess()) return
      const categoryType = (res.getData() ?? []).find((t) => t.name === '资源分类')
      if (!categoryType) return
      resourceTagOptions.push(
        ...categoryType.tags.map((t) => ({ value: t.id, label: t.name }))
      )
      resourceTagIds.value = new Set(categoryType.tags.map((t) => t.id))
    }
    onMounted(loadResourceTags)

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

    // ========== 多选批量操作 ==========
    // SearchTable 把 config.table 展开成 nativeProps 直传 AntTable；
    // table 配置须为函数式（useComputedValue 支持 () => T），每次渲染生成纯对象，
    // rowSelection.selectedRowKeys 读取 ref.value，选中态/工具条计数随之响应更新
    const selectedRowKeys = ref<string[]>([])
    const makeRowSelection = () => ({
      selectedRowKeys: selectedRowKeys.value,
      onChange: (keys: (string | number)[]) => {
        selectedRowKeys.value = keys.map(String)
      }
    })
    const clearSelection = () => {
      selectedRowKeys.value = []
    }
    const handleCheckSelected = () => {
      const ids = selectedRowKeys.value
      if (!ids.length) return
      if (ids.length > 50) {
        message.warning(`单次最多检测 50 条，当前已选 ${ids.length} 条，请减少选中数量`)
        return
      }
      startLinkCheck({ ids, limit: ids.length })
    }

    // ========== 批量上架/下架（多选操作；删除不提供批量） ==========
    const handleBatchSetStatus = (ids: string[], status: number) => {
      if (!ids.length) return
      if (ids.length > 100) {
        message.warning(`单次最多操作 100 条，当前已选 ${ids.length} 条，请减少选中数量`)
        return
      }
      const isOffline = status === SHARE_STATUS.OFFLINE
      const actionLabel = isOffline ? '下架' : '上架'
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: `批量${actionLabel}`,
        width: 420,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源执行{actionLabel}操作。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              已删除记录不会被操作；实际生效条数以结果提示为准。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              type="primary"
              onClick={async () => {
                modal?.close?.()
                try {
                  const res = await adminBatchShareStatus({ ids, status })
                  if (res?.isSuccess()) {
                    message.success(`已${actionLabel} ${res.getData()?.affected ?? 0} 条`)
                  }
                  refresh()
                  clearSelection()
                } catch {
                  // 失败提示由 reqToast 统一处理
                }
              }}
            >
              确定{actionLabel}
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        )
      })
    }

    // 单条下架：真下架（OFFLINE，可恢复），不再误用删除接口
    const handleOffline = async (record: any) => {
      const res = await adminBatchShareStatus({ ids: [record.id], status: SHARE_STATUS.OFFLINE })
      if (res?.isSuccess()) {
        message.success('已下架')
        refresh()
      }
    }

    // ========== 手动匹配 TMDB（2026-09-07） ==========
    const handleManualMatch = (record: ShareItem) => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '手动匹配影视信息',
        width: 760,
        rootClassName: 'tmdb-manual-match-modal-wrapper',
        content: () => (
          <TmdbManualMatchModal
            share={record}
            onSuccess={() => refresh()}
            onClose={() => modal?.close?.()}
          />
        )
      })
    }
    // ========== TMDB 批量匹配（异步任务 + WS 进度，镜像链接检测模式） ==========
    const TMDB_ENRICH_MSG_KEY = 'admin-share-tmdb-enrich'

    let tmdbEnrichActive = false
    let tmdbEnrichUnsubs: Array<() => void> = []
    let tmdbEnrichTimeoutTimer: ReturnType<typeof setTimeout> | null = null

    const teardownTmdbEnrich = (closeToast: boolean) => {
      tmdbEnrichUnsubs.forEach(unsub => unsub())
      tmdbEnrichUnsubs = []
      if (tmdbEnrichTimeoutTimer) clearTimeout(tmdbEnrichTimeoutTimer)
      tmdbEnrichTimeoutTimer = null
      if (closeToast) message.destroy(TMDB_ENRICH_MSG_KEY)
      tmdbEnrichActive = false
    }

    onBeforeUnmount(() => teardownTmdbEnrich(true))

    const handleBatchTmdbEnrich = async (ids: string[]) => {
      if (tmdbEnrichActive) {
        message.warning('已有 TMDB 匹配任务进行中，请等待完成')
        return
      }
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '批量匹配 TMDB',
        width: 420,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源重新执行：
            <br />1. 探测网盘分享的真实标题/文件树
            <br />2. 用真实标题匹配 TMDB 官方条目并覆盖现有元数据
            <br />
            <span class="admin-share-enrich-confirm__warn">注意：已正确匹配的记录也会被重新匹配覆盖。</span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              type="primary"
              onClick={async () => {
                modal?.close?.()
                tmdbEnrichActive = true
                try {
                  const res = await adminTmdbEnrichByIds(ids)
                  const start = res?.getData()
                  if (!start?.jobId) {
                    message.info('没有可匹配的记录')
                    tmdbEnrichActive = false
                    return
                  }
                  message.loading({ key: TMDB_ENRICH_MSG_KEY, content: `TMDB 匹配中 0/${start.total}…`, duration: 0 })
                  tmdbEnrichTimeoutTimer = setTimeout(() => {
                    teardownTmdbEnrich(true)
                    message.info('匹配耗时较长，已转入后台继续执行，结果请稍后刷新列表查看')
                  }, start.total * 20_000 + 60_000)
                  tmdbEnrichUnsubs = [
                    realtimeClient.subscribe(
                      `share:tmdb-enrich:${start.jobId}:progress`,
                      (event: RealtimeEvent<TmdbEnrichProgress>) => {
                        const p = event.data
                        message.loading({
                          key: TMDB_ENRICH_MSG_KEY,
                          content: `TMDB 匹配中 ${p.current}/${p.total}（成功 ${p.summary.enriched} / 未匹配 ${p.summary.notFound} / 失败 ${p.summary.failed}）…`,
                          duration: 0
                        })
                      }
                    ),
                    realtimeClient.subscribe(
                      `share:tmdb-enrich:${start.jobId}:finished`,
                      (event: RealtimeEvent<TmdbEnrichSummary>) => {
                        const s = event.data
                        teardownTmdbEnrich(false)
                        message.success({
                          key: TMDB_ENRICH_MSG_KEY,
                          content: `TMDB 匹配完成：成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}，共 ${s.total} 条`,
                          duration: 5
                        })
                        refresh()
                      }
                    )
                  ]
                } catch (err: any) {
                  message.error(err?.message || '触发 TMDB 匹配失败')
                  tmdbEnrichActive = false
                }
              }}
            >
              开始匹配
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        )
      })
    }

    const handleEnrichSelected = () => {
      const ids = selectedRowKeys.value
      if (!ids.length) return
      if (ids.length > 100) {
        message.warning(`单次最多匹配 100 条，当前已选 ${ids.length} 条，请减少选中数量`)
        return
      }
      handleBatchTmdbEnrich(ids)
    }

    // ========== 批量找回提取码（异步任务 + WS 进度，镜像链接检测模式；2026-09-09） ==========
    // 对选中的缺码资源：诊断需码 → 反搜第三方收录页配对候选码 → 平台实证 → 回填 extractCode。
    // 单条需多次搜索（UAPI 聚合 6~20s/次），耗时明显长于链接检测，单次上限 20 条
    const PASSCODE_RECOVERY_MSG_KEY = 'admin-share-passcode-recovery'

    let passcodeRecoveryActive = false
    let passcodeRecoveryUnsubs: Array<() => void> = []
    let passcodeRecoveryTimeoutTimer: ReturnType<typeof setTimeout> | null = null

    const teardownPasscodeRecovery = (closeToast: boolean) => {
      passcodeRecoveryUnsubs.forEach(unsub => unsub())
      passcodeRecoveryUnsubs = []
      if (passcodeRecoveryTimeoutTimer) clearTimeout(passcodeRecoveryTimeoutTimer)
      passcodeRecoveryTimeoutTimer = null
      if (closeToast) message.destroy(PASSCODE_RECOVERY_MSG_KEY)
      passcodeRecoveryActive = false
    }

    onBeforeUnmount(() => teardownPasscodeRecovery(true))

    const handleBatchPasscodeRecover = async (ids: string[]) => {
      if (passcodeRecoveryActive) {
        message.warning('已有提码找回任务进行中，请等待完成')
        return
      }
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '找回提取码',
        width: 460,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源逐条执行：诊断是否缺码 → 反搜第三方收录页配对提取码 →
            网盘官方接口验证 → 验证通过才写回。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              仅支持百度/夸克；单条需多次搜索，耗时较长；已有提取码的资源会自动跳过，不会被覆盖。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              type="primary"
              onClick={async () => {
                modal?.close?.()
                passcodeRecoveryActive = true
                try {
                  const res = await adminPasscodeRecover(ids)
                  const start = res?.getData()
                  if (!start?.jobId) {
                    message.info('选中资源中没有可处理的条目')
                    passcodeRecoveryActive = false
                    return
                  }
                  message.loading({
                    key: PASSCODE_RECOVERY_MSG_KEY,
                    content: `提取码找回中 0/${start.total}…`,
                    duration: 0
                  })
                  // 安全超时：单条上限按 2 分钟估；超时转后台，服务端继续跑完写库
                  passcodeRecoveryTimeoutTimer = setTimeout(() => {
                    teardownPasscodeRecovery(true)
                    message.info('找回耗时较长，已转入后台继续执行，结果请稍后刷新列表查看')
                  }, start.total * 120_000 + 60_000)
                  passcodeRecoveryUnsubs = [
                    realtimeClient.subscribe(
                      `share:passcode-recovery:${start.jobId}:progress`,
                      (event: RealtimeEvent<PasscodeRecoveryProgress>) => {
                        const p = event.data
                        message.loading({
                          key: PASSCODE_RECOVERY_MSG_KEY,
                          content: `提取码找回中 ${p.current}/${p.total}（找回 ${p.summary.recovered} / 跳过 ${p.summary.skipped} / 失败 ${p.summary.failed}）…`,
                          duration: 0
                        })
                      }
                    ),
                    realtimeClient.subscribe(
                      `share:passcode-recovery:${start.jobId}:finished`,
                      (event: RealtimeEvent<PasscodeRecoverySummary>) => {
                        const s = event.data
                        teardownPasscodeRecovery(false)
                        message.success({
                          key: PASSCODE_RECOVERY_MSG_KEY,
                          content: `提码找回完成：找回 ${s.recovered} / 跳过 ${s.skipped} / 失败 ${s.failed}，共 ${s.total} 条`,
                          duration: 6
                        })
                        refresh()
                      }
                    )
                  ]
                } catch (err: any) {
                  message.error(err?.message || '触发提码找回失败')
                  passcodeRecoveryActive = false
                }
              }}
            >
              开始找回
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        )
      })
    }

    const handleRecoverSelected = () => {
      const ids = selectedRowKeys.value
      if (!ids.length) return
      if (ids.length > 20) {
        message.warning(`单次最多找回 20 条，当前已选 ${ids.length} 条，请减少选中数量`)
        return
      }
      handleBatchPasscodeRecover(ids)
    }

    // toolbar 用函数式插槽（渲染时才求值，选中计数随 ref 响应更新）；
    // rowSelection 传普通对象，selectedRowKeys 引用外部 ref（antd-vue 内部兼容 Ref 读取）
    const renderToolbar = () => (
      <div class="admin-share-batch-bar">
        <Button onClick={handleBatchLinkCheck}>批量检测链接</Button>
        {selectedRowKeys.value.length > 0 && (
          <span class="admin-share-batch-bar__selection">
            <span class="admin-share-batch-bar__count">已选 {selectedRowKeys.value.length} 条</span>
            <Button type="primary" disabled={linkCheckActive} onClick={handleCheckSelected}>
              检测链接
            </Button>
            <Button disabled={tmdbEnrichActive} onClick={() => handleBatchSetStatus(selectedRowKeys.value, SHARE_STATUS.OFFLINE)}>
              下架
            </Button>
            <Button type="primary" ghost onClick={() => handleBatchSetStatus(selectedRowKeys.value, SHARE_STATUS.ONLINE)}>
              上架
            </Button>
            <Button type="primary" ghost disabled={tmdbEnrichActive} onClick={handleEnrichSelected}>
              匹配 TMDB
            </Button>
            <Button type="primary" ghost disabled={passcodeRecoveryActive} onClick={handleRecoverSelected}>
              找回提取码
            </Button>
            <Button type="text" onClick={clearSelection}>
              取消选择
            </Button>
          </span>
        )}
      </div>
    )


    // toolbar 用渲染函数插槽（每次渲染求值 → 选中计数/按钮禁用态随 ref 响应更新）；
    // useSearchTable 只把第二参 slots 透传给 SearchTable，_Table 函数组件不吃 v-slots
    const { Table, refresh } = useSearchTable({
      key: 'admin-share-list',
      title: '分享管理',
      className: 'admin-share-list',
      requestURL: '/api/admin/share/list',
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
            config: { options: PLATFORM_TAG_OPTIONS }
          },
          {
            key: 'tagIds',
            label: '类型',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: resourceTagOptions, placeholder: '全部类型' }
          },
          {
            key: 'status',
            label: '状态',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: SHARE_STATUS_TAG_OPTIONS }
          },
          {
            key: 'linkStatus',
            label: '链接状态',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: LINK_STATUS_TAG_OPTIONS }
          },
          {
            key: 'sourceType',
            label: '来源类型',
            type: 'select',
            autoSearchOnChange: true,
            fixed: true,
            flex: 2,
            minWidth: 150,
            config: { options: SOURCE_TYPE_TAG_OPTIONS }
          }
        ]
      },
      onInterceptRequest: (params) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword,
        platform: params.platform || undefined,
        // 字符串直传（axios 默认把数组序列化成 tagIds[]=x，后端 q.tagIds 取不到）
        tagIds: params.tagIds
          ? Array.isArray(params.tagIds)
            ? params.tagIds.join(',')
            : String(params.tagIds)
          : undefined,
        status: params.status !== undefined && params.status !== null && params.status !== ''
          ? Number(params.status)
          : undefined,
        linkStatus: params.linkStatus !== undefined && params.linkStatus !== null && params.linkStatus !== ''
          ? Number(params.linkStatus)
          : undefined,
        sourceType: params.sourceType || undefined
      }),
      table: () => ({
        rowSelection: makeRowSelection(),
        columns: [
          { dataIndex: 'title', title: '标题', minWidth: 200 },
          {
            dataIndex: 'platform',
            title: '平台',
            width: 100,
            customRender: ({ text }: any) => {
              const conf = PLATFORM_TAG_LABEL[text as string]
              return conf ? <Tag color={conf.color}>{conf.label}</Tag> : text || '-'
            }
          },
          {
            dataIndex: 'extractCode',
            title: '提取码',
            width: 130,
            customRender: ({ record }: any) => {
              const status = deriveCodeStatus(record)
              if (record.extractCode) {
                return (
                  <span class="admin-share-code-cell">
                    <span class="admin-share-code-cell__code">{status.label}</span>
                    <Button type="link" size="small" onClick={() => copy(record.extractCode!)}>
                      复制
                    </Button>
                  </span>
                )
              }
              return <Tag color={status.color}>{status.label}</Tag>
            }
          },
          {
            dataIndex: 'categoryId',
            title: '分类',
            width: 100,
            customRender: ({ text }: any) => store.categories.find((c: any) => c.id === text)?.name || '-'
          },
          {
            dataIndex: 'tags',
            title: '类型',
            width: 120,
            customRender: ({ record }: any) => {
              // 只展示"资源分类"类型下的标签（tmdb 的科幻/动作等 genre 不在此列）
              const typeTags = (record.tags ?? []).filter((t: any) => resourceTagIds.value.has(t.id))
              if (!typeTags.length) return '-'
              return (
                <span>
                  {typeTags.map((t: any) => (
                    <Tag key={t.id} color="blue">{t.name}</Tag>
                  ))}
                </span>
              )
            }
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
            width: 320,
            fixed: 'right',
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  { title: '详情', type: 'default', onClick: () => handleViewDetail(record) },
                  { title: '检测', type: 'primary', onClick: () => handleLinkCheck(record) },
                  {
                    title: record.tmdbMeta?.manualMatched ? '已手动匹配' : '手动匹配',
                    type: record.tmdbMeta?.manualMatched ? 'default' : 'primary',
                    onClick: () => handleManualMatch(record)
                  },
                  ...(record.status === SHARE_STATUS.ONLINE
                    ? [{ title: '下架', type: 'danger', onClick: () => handleOffline(record) }]
                    : record.status === SHARE_STATUS.OFFLINE
                      ? [
                          { title: '恢复', type: 'default', onClick: () => handleRestore(record) },
                          { title: '删除', type: 'danger', onClick: () => handleRemove(record) }
                        ]
                      : [])
                ]
              })
          }
        ]
      })
    } as any, { toolbar: renderToolbar })

    // 预加载分类用于列渲染
    store.fetchCategories()

    return () => <Table />
  }
})
