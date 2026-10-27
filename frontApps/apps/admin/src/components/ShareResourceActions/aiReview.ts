/**
 * useAiReview - 「AI 识别」状态机（自 ShareResourceActions/index.tsx 原样迁出的组合函数）
 *
 * 定向触发 LLM 审查（GLM/StepFun 等通道，后端 env 决定），异步任务：
 * WS share:ai-review:<runId>:finished 汇总（识别内容类型/works 收录/证据落 aiReviewResult）。
 *
 * 单实例语义：必须在宿主 setup 顶层调用一次——同一组件实例只建一份 runner，
 * dropdown 与 buttons 双形态共用同一 aiReviewing/openAiReview；组件卸载自动退订 WS。
 */
import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { message } from '@pkg/ui'
import { realtimeClient } from '@/services/realtimeClient'
import { adminAiReviewShare, adminGetShareDetail } from '@/api/share'
import { taskEventKey } from '@/constants/share'

export interface UseAiReviewOptions {
  /** 资源 id 取值器：触发时与 WS 回调内各自求值，保持原 props.record.id 读取时序 */
  recordId: () => string
  /** 识别完成后是否跳转到资源当前归属的作品页（作品页宿主传 true） */
  navigateToWorkAfterAiReview: () => boolean
  /** 任一操作成功后的宿主刷新回调（等价原 emitChanged） */
  onChanged: () => void
}

export function useAiReview(options: UseAiReviewOptions) {
  const { recordId, navigateToWorkAfterAiReview, onChanged } = options
  const router = useRouter()

  // ---- AI 识别（2026-10-05）：定向触发 LLM 审查（GLM/StepFun 等通道，后端 env 决定）----
  // 异步任务：WS share:ai-review:<runId>:finished 汇总（识别内容类型/works 收录/证据落 aiReviewResult）
  const aiReviewing = ref(false)
  let aiReviewUnsubFinished: (() => void) | null = null
  let aiReviewUnsubProgress: (() => void) | null = null
  let aiReviewTimer: ReturnType<typeof setTimeout> | undefined

  const teardownAiReviewWs = () => {
    aiReviewUnsubFinished?.()
    aiReviewUnsubProgress?.()
    aiReviewUnsubFinished = null
    aiReviewUnsubProgress = null
    clearTimeout(aiReviewTimer)
  }

  const openAiReview = () => {
    if (aiReviewing.value) return
    aiReviewing.value = true
    const key = `share-resource-actions:ai-review:${recordId()}`
    message.loading({ content: 'AI 识别中（LLM 后台分析内容并收录作品信息）…', key, duration: 0 })
    // 安全超时：单资源 LLM 审查正常 1-3 分钟，5 分钟兜底解除占用
    aiReviewTimer = setTimeout(() => {
      message.error({ content: 'AI 识别超时未完成，请稍后查看审查状态或重试', key })
      teardownAiReviewWs()
      aiReviewing.value = false
    }, 5 * 60 * 1000)

    adminAiReviewShare(recordId())
      .then((res) => {
        if (!res?.isSuccess()) {
          message.error({ content: res?.msg || 'AI 识别触发失败', key })
          teardownAiReviewWs()
          aiReviewing.value = false
          return
        }
        const runId = res.getData()?.runId
        if (!runId) {
          message.info({ content: '没有需要识别的内容', key })
          teardownAiReviewWs()
          aiReviewing.value = false
          return
        }
        const unsub = realtimeClient.subscribe(taskEventKey.aiReview(runId, 'finished'), (event: any) => {
          const s = event?.data ?? event
          const parts: string[] = []
          for (const [k, v] of Object.entries(s?.stats ?? {})) parts.push(`${k} ${v}`)
          message.success({
            content: `AI 识别完成（共 ${s?.total ?? 1} 条${parts.length ? '：' + parts.join('，') : ''}）`,
            key,
            duration: 4
          })
          teardownAiReviewWs()
          onChanged()
          // 识别可能改变作品分组（误配纠正/works 收录）——作品页宿主跳转到资源当前归属的作品页
          if (navigateToWorkAfterAiReview()) {
            void (async () => {
              try {
                const detail = await adminGetShareDetail(recordId())
                const gk = (detail?.isSuccess() ? detail.getData()?.shareItems ?? [] : [])[0]?.groupKey
                if (gk) void router.push(`/share/work/${encodeURIComponent(gk)}`)
              } catch { /* 跳转失败静默（宿主已有刷新兜底） */ }
            })()
          }
        })
        aiReviewUnsubFinished = unsub
      })
      .catch((e) => {
        message.error({ content: `AI 识别触发失败：${e?.message || e}`, key })
        teardownAiReviewWs()
        aiReviewing.value = false
      })
  }

  // 组件卸载自动退订（原 index.tsx onBeforeUnmount teardown 语义等价迁入）
  onBeforeUnmount(() => {
    teardownAiReviewWs()
  })

  return { aiReviewing, openAiReview }
}
