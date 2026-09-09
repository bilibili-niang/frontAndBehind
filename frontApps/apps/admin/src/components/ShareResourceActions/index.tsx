/**
 * ShareResourceActions - 分享资源管理员操作按钮组（业务通用组件）
 *
 * 面向单个分享资源的全部管理操作，封装为一个按钮组，任意展示单个资源的场景
 * （C 端详情页 / 后台列表操作列 / 详情弹窗）都可直接接入：
 *   - 仅管理员可见（非 admin 渲染 null，接口侧另有 roleMust 兜底）
 *   - 异步任务（链接检测 / TMDB 刮削 / 提码找回）内建 WS 进度与安全超时
 *   - 数据变更后通过 onChanged 通知宿主刷新
 *
 * props:
 *   - record:    ShareItem（至少含 id/status/extractCode/tmdbMeta）
 *   - onChanged: 任一操作成功后的刷新回调
 */
import { computed, defineComponent, type PropType, type VNode } from 'vue'
import { Button, message, Modal } from '@pkg/ui'
import { useModal, usePermissionStore } from '@pkg/core'
import { commonDelete } from '@pkg/utils'
import {
  adminBatchShareStatus,
  adminLinkCheck,
  adminPasscodeRecover,
  adminRemoveShare,
  adminRestoreShare,
  adminTmdbEnrichByIds,
  type ShareItem
} from '@/api/share'
import { SHARE_STATUS } from '@/constants/share'
import { useShareAsyncJob } from '@/composables/useShareAsyncJob'
import TmdbManualMatchModal from '@/views/admin/share/list/components/TmdbManualMatchModal'
import './index.scss'

export default defineComponent({
  name: 'ShareResourceActions',
  props: {
    record: { type: Object as PropType<ShareItem>, required: true },
    onChanged: { type: Function as PropType<() => void>, default: undefined }
  },
  setup(props) {
    const permissionStore = usePermissionStore()
    const emitChanged = () => props.onChanged?.()

    // C 端接口只回线上资源，status 缺省视为 ONLINE
    const status = computed(() => props.record.status ?? SHARE_STATUS.ONLINE)
    const isOnline = computed(() => status.value === SHARE_STATUS.ONLINE)
    const isOffline = computed(() => status.value === SHARE_STATUS.OFFLINE)
    const hasCode = computed(() => Boolean(props.record.extractCode))

    // ---- 链接检测：直接执行 ----
    const linkJob = useShareAsyncJob<{
      valid: number; invalid: number; error: number
    }, { total: number; valid: number; invalid: number; error: number }>({
      msgKey: 'share-resource-actions:link-check',
      emptyMessage: '没有待检测的链接',
      runningLabel: '链接检测中',
      start: () => adminLinkCheck({ ids: [props.record.id], limit: 1 }),
      topicPrefix: 'share:link-check',
      estimateMsPerItem: 15_000,
      bufferMs: 30_000,
      formatProgress: (s, c, t) =>
        `链接检测中 ${c}/${t}（有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}）…`,
      formatDone: (s, t) => `检测完成：有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}，共 ${t} 条`,
      onFinished: emitChanged
    })

    // ---- TMDB 刮削：确认后执行（会覆盖现有元数据） ----
    const tmdbJob = useShareAsyncJob<{
      enriched: number; notFound: number; failed: number
    }, { total: number; enriched: number; notFound: number; failed: number }>({
      msgKey: 'share-resource-actions:tmdb-enrich',
      emptyMessage: '没有可匹配的记录',
      runningLabel: 'TMDB 匹配中',
      start: () => adminTmdbEnrichByIds([props.record.id]),
      topicPrefix: 'share:tmdb-enrich',
      estimateMsPerItem: 20_000,
      bufferMs: 60_000,
      formatProgress: (s, c, t) =>
        `TMDB 匹配中 ${c}/${t}（成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}）…`,
      formatDone: (s, t) => `TMDB 匹配完成：成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}，共 ${t} 条`,
      onFinished: emitChanged
    })

    // ---- 提码找回：确认后执行（已有提取码自动跳过，故缺码时才展示） ----
    const passcodeJob = useShareAsyncJob<{
      recovered: number; skipped: number; failed: number
    }, { total: number; recovered: number; skipped: number; failed: number }>({
      msgKey: 'share-resource-actions:passcode-recovery',
      emptyMessage: '该资源没有可处理的条目',
      runningLabel: '提取码找回中',
      start: () => adminPasscodeRecover([props.record.id]),
      topicPrefix: 'share:passcode-recovery',
      estimateMsPerItem: 120_000,
      bufferMs: 60_000,
      formatProgress: (s, c, t) =>
        `提取码找回中 ${c}/${t}（找回 ${s.recovered} / 跳过 ${s.skipped} / 失败 ${s.failed}）…`,
      formatDone: (s, t) => `提码找回完成：找回 ${s.recovered} / 跳过 ${s.skipped} / 失败 ${s.failed}，共 ${t} 条`,
      onFinished: emitChanged
    })

    // ---- 上下架 / 恢复 / 删除 ----
    const doSetStatus = async (next: number) => {
      const label = next === SHARE_STATUS.OFFLINE ? '下架' : '上架'
      const res = await adminBatchShareStatus({ ids: [props.record.id], status: next })
      if (res?.isSuccess()) message.success(`已${label}`)
      emitChanged()
    }

    const setStatus = (next: number) => {
      // 下架对 C 端可见性影响大，需二次确认；上架为低风险动作直接执行
      if (next === SHARE_STATUS.OFFLINE) {
        confirmAction(
          '确认下架',
          <div class="share-resource-actions__confirm">
            下架后该资源将从资源广场隐藏，已获知的链接仍可访问。
            <br />
            <span class="share-resource-actions__confirm-warn">
              可随时通过「上架」重新发布。
            </span>
          </div>,
          '确认下架',
          () => doSetStatus(next)
        )
        return
      }
      doSetStatus(next)
    }

    const handleRestore = async () => {
      const res = await adminRestoreShare(props.record.id)
      if (res?.isSuccess()) message.success('已恢复')
      emitChanged()
    }

    const handleRemove = () => {
      commonDelete(
        { id: props.record.id, name: props.record.title || props.record.id },
        (id: string) => adminRemoveShare(id),
        emitChanged
      )
    }

    // ---- 确认弹窗（统一走 @pkg/ui Modal.confirm，与 commonDelete/useCrud 同款） ----
    const confirmAction = (title: string, content: VNode, okText: string, onOk: () => unknown) => {
      Modal.confirm({
        title,
        content,
        okText,
        cancelText: '取消',
        maskClosable: true,
        onOk: () => onOk()
      })
    }

    const confirmEnrich = () =>
      confirmAction(
        '重新匹配 TMDB',
        <div class="share-resource-actions__confirm">
          将重新探测该资源的网盘真实标题/文件树，并用真实标题匹配 TMDB 官方条目。
          <br />
          <span class="share-resource-actions__confirm-warn">
            注意：会覆盖现有影片元数据，已正确匹配的记录也会被重新匹配。
          </span>
        </div>,
        '开始匹配',
        tmdbJob.run
      )

    const confirmRecover = () =>
      confirmAction(
        '找回提取码',
        <div class="share-resource-actions__confirm">
          将诊断该资源是否缺码，反搜第三方收录页配对提取码，并经网盘官方接口验证后回填。
          <br />
          <span class="share-resource-actions__confirm-warn">
            仅支持百度/夸克；单条需多次搜索，耗时较长；已有提取码会自动跳过。
          </span>
        </div>,
        '开始找回',
        passcodeJob.run
      )

    // ---- 手动匹配 TMDB（复用后台匹配弹窗） ----
    const openManualMatch = () => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '手动匹配 TMDB',
        width: 760,
        rootClassName: 'tmdb-manual-match-modal-wrapper',
        content: () => (
          <TmdbManualMatchModal
            share={props.record}
            onSuccess={() => {
              modal?.close?.()
              emitChanged()
            }}
            onClose={() => modal?.close?.()}
          />
        )
      })
    }

    return () => {
      if (!permissionStore.isAdmin) return null
      return (
        <div class="share-resource-actions">
          <span class="share-resource-actions__label">管理员操作</span>
          <div class="share-resource-actions__group">
            <Button size="small" disabled={linkJob.active.value} onClick={() => linkJob.run()}>
              检测链接
            </Button>
            {isOnline.value && (
              <Button size="small" danger onClick={() => setStatus(SHARE_STATUS.OFFLINE)}>
                下架
              </Button>
            )}
            {isOffline.value && (
              <Button size="small" type="primary" ghost onClick={() => setStatus(SHARE_STATUS.ONLINE)}>
                上架
              </Button>
            )}
            <Button size="small" disabled={tmdbJob.active.value} onClick={confirmEnrich}>
              TMDB 刮削
            </Button>
            <Button size="small" onClick={openManualMatch}>
              {props.record.tmdbMeta?.manualMatched ? '重新手动匹配' : '手动匹配'}
            </Button>
            {!hasCode.value && (
              <Button size="small" disabled={passcodeJob.active.value} onClick={confirmRecover}>
                找回提取码
              </Button>
            )}
            {isOffline.value && (
              <Button size="small" onClick={handleRestore}>
                恢复
              </Button>
            )}
            {isOffline.value && (
              <Button size="small" danger onClick={handleRemove}>
                删除
              </Button>
            )}
          </div>
        </div>
      )
    }
  }
})
