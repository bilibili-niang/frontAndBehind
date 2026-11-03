import { message } from '@pkg/ui'
import router from '@/router'
import request from '@/api/request'
import { useAuthStore } from '@/store/auth'
import type { UserInfo } from '@/store/auth'
import { notifyLoginSuccess } from '@/composables/authFlow'

/**
 * GitHub OAuth 回调落地（2026-10-28，B14 自 App.tsx 抽出）：
 * - 登录场景：后端 302 回首页带一次性 github_ticket，此处 exchange 换登录态 → setAuth → 清参数。
 *   放根组件 setup 顶层任何页面落地都能消费。
 * - 绑定场景：账号设置-安全绑定成功后端 302 回首页带 github_bind=ok，此处只提示并清参数
 *   （绑定状态由账号设置页自己拉 bind-status）；失败走 github_error 既有提示位。
 */

/** 清 URL 上的回调参数。必须等 router ready：vue-router 初始化的规范化 replace 会把原始
 * URL（含回调参数）写回 history，直接 replaceState 会被竞态覆盖（实测线上复现）。
 * router 就绪后再清，一次覆盖成功/失败两条路径——ticket 是一次性的，失败也不该留在 URL 里反复重放 */
const clearUrlParam = (key: string) => {
  router.isReady().then(() => {
    if (new URLSearchParams(window.location.search).has(key)) {
      void router.replace(window.location.pathname)
    }
  })
}

/** GitHub 登录回调（github_ticket） */
const handleGithubTicket = (ticket: string) => {
  clearUrlParam('github_ticket')
  request<{ token: string; userInfo: UserInfo }>({
    url: '/api/auth/github/exchange',
    method: 'get',
    params: { ticket },
    noToken: true,
  })
    .then((res) => {
      // 拦截器已返回业务体（ResponseData），直接取 data；token 缺失（含 200+success:false）显式报错
      const data = res?.data
      if (data?.token) {
        useAuthStore().setAuth(data.token, data.userInfo)
        notifyLoginSuccess() // 关闭跳转前遗留的登录弹窗并唤醒等待者
        message.success('GitHub 登录成功')
      } else {
        message.error('GitHub 登录失败，请重试')
      }
    })
    .catch(() => message.error('GitHub 登录失败，请重试'))
}

/** GitHub 绑定回调（github_bind） */
const handleGithubBind = (bindState: string) => {
  if (bindState === 'ok') message.success('GitHub 绑定成功')
  clearUrlParam('github_bind')
}

/** 根组件 setup 顶层调用：按 URL 参数分流登录/绑定两条回调路径 */
export function useGithubCallback() {
  const githubTicket = new URLSearchParams(window.location.search).get('github_ticket')
  if (githubTicket) handleGithubTicket(githubTicket)

  const githubBind = new URLSearchParams(window.location.search).get('github_bind')
  if (githubBind) handleGithubBind(githubBind)
}
