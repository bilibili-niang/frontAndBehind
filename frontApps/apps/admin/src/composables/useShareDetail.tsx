import { useModal } from '@pkg/core'
import { Button } from '@pkg/ui'
import { copyText } from '@pkg/utils'
import { adminGetShareDetail } from '@/api/share'
import { SHARE_MODAL_WIDTH } from '@/constants/share'
import ShareDetailModal from '@/views/admin/share/components/ShareDetailModal'

/**
 * 资源详情弹窗（跨页复用，2026-11-24 自 list 页 handleViewDetail 抽出）
 *
 * 拉取 adminGetShareDetail 后以 useModal 承载 ShareDetailModal；
 * 底部 actions：打开网盘链接 / 复制链接 / 检测此链接（宿主注入 onLinkCheck 才渲染，
 * list 页走 useShareJobs，条目成员资源弹窗走 useShareLinkCheck）/ 关闭。
 * useModal 每次取新 zIndex，成员资源弹窗之上叠开无需关闭原弹窗。
 */
export interface UseShareDetailOptions {
  /** 传了才渲染「检测此链接」按钮；点击后先关详情弹窗再触发宿主检测任务 */
  onLinkCheck?: (shareId: string) => void
}

export const useShareDetail = (options: UseShareDetailOptions = {}) => {
  const openShareDetail = async (shareId: string) => {
    // 失败提示由 api 层 reqToast 统一处理（失败 resolve null），调用方只保留空值流程分支
    const res = await adminGetShareDetail(shareId)
    if (!res?.isSuccess()) {
      return
    }
    const detail = res.getData()
    if (!detail) {
      return
    }
    let modal: { close?: () => void } | null = null
    modal = useModal({
      title: '资源详情',
      width: SHARE_MODAL_WIDTH.DETAIL,
      rootClassName: 'admin-share-detail-modal',
      content: () => <ShareDetailModal detail={detail} />,
      actions: () => (
        <>
          {detail.url && (
            <Button
              type="primary"
              onClick={() => window.open(detail.url, '_blank', 'noopener')}
            >
              打开网盘链接
            </Button>
          )}
          {detail.url && (
            <Button onClick={() => copyText(detail.url, '复制链接成功')}>复制链接</Button>
          )}
          {options.onLinkCheck && (
            <Button
              onClick={() => {
                modal?.close?.()
                options.onLinkCheck?.(shareId)
              }}
            >
              检测此链接
            </Button>
          )}
          <Button onClick={() => modal?.close?.()}>关闭</Button>
        </>
      ),
    })
  }

  return { openShareDetail }
}
