import { BaseApp } from '@pkg/core'
import { defineComponent, onMounted } from 'vue'
import { RouterView } from 'vue-router'
import { Analytics } from '@vercel/analytics/vue'
import '@pkg/styles'
import './app.scss'
import { initTheme } from '@/composables/theme'
import { createDebugLogger } from '@pkg/debug'
import { useAuthStore } from '@/store/auth'
import { message } from '@pkg/ui'
import { SpeedInsights } from "@vercel/speed-insights/vue"
import { notifyLoginSuccess, openLoginModal, waitForLogin } from '@/composables/authFlow'
import type { LoginRequiredEvent } from '@pkg/core'

export default defineComponent({
  name: 'App',
  setup() {
    // 初始化主题（优先本地存储；否则跟随系统偏好）
    initTheme()

    // GitHub OAuth 回调落地（2026-10-28）：后端 302 回首页带一次性 github_ticket，
    // 此处 exchange 换登录态 → setAuth → 清参数。放 setup 顶层任何页面落地都能消费。
    const githubTicket = new URLSearchParams(window.location.search).get('github_ticket')
    if (githubTicket) {
      // 清 ticket 必须等 router ready：vue-router 初始化的规范化 replace 会把原始 URL（含
      // ticket）写回 history，直接 replaceState 会被竞态覆盖（实测线上复现）。router 就绪后
      // 再清，一次覆盖成功/失败两条路径——ticket 是一次性的，失败也不该留在 URL 里反复重放
      import('@/router').then(({ default: router }) =>
        router.isReady().then(() => {
          if (window.location.search.includes('github_ticket')) {
            void router.replace(window.location.pathname)
          }
        })
      )
      import('@/api/request')
        .then(({ default: request }) =>
          request<{ token: string; userInfo: { id: string; userName: string; avatar: string | null } }>({
            url: '/api/auth/github/exchange',
            method: 'get',
            params: { ticket: githubTicket },
            noToken: true,
          })
        )
        .then((res) => {
          const data = (res as any)?.data ?? (res as any)
          if (data?.token) {
            useAuthStore().setAuth(data.token, data.userInfo)
            notifyLoginSuccess() // 关闭跳转前遗留的登录弹窗并唤醒等待者
            message.success('GitHub 登录成功')
          }
        })
        .catch(() => message.error('GitHub 登录失败，请重试'))
    }

    // GitHub 绑定回调落地（账号设置-安全绑定）：绑定成功后端 302 回首页带 github_bind=ok，
    // 此处只提示并清参数（绑定状态由账号设置页自己拉 bind-status）；失败走 github_error 既有提示位
    const githubBind = new URLSearchParams(window.location.search).get('github_bind')
    if (githubBind) {
      if (githubBind === 'ok') message.success('GitHub 绑定成功')
      import('@/router').then(({ default: router }) =>
        router.isReady().then(() => {
          if (window.location.search.includes('github_bind')) {
            void router.replace(window.location.pathname)
          }
        })
      )
    }

    // 监听登录请求事件（@pkg/core 的 useLoginGuard requireLogin 未登录时发 'login-required'，
    // 此处桥接到本应用 authFlow 登录框；hook 本身不注册监听，无需调用）
    import('@pkg/core').then(({ emitter }) => {
      emitter.on('login-required', async (event: LoginRequiredEvent) => {
        openLoginModal()
        await waitForLogin()
        if (event?.callback) {
          await event.callback()
        }
      })
    })

    // 调试日志捕获：仅在开发模式启用，build-only 打包时通过 import.meta.env.DEV 被 Vite tree-shake 掉
    if (import.meta.env.DEV) {
      onMounted(() => {
        createDebugLogger()
      })
    }

    return () => (
      <>
        <BaseApp>
          <RouterView/>
          {/* Vercel 统计：dev 下 SDK 会刷 debug 日志并注册 unload，仅生产挂载 */}
          {import.meta.env.PROD ? (
            <>
              <Analytics mode="auto" />
              <SpeedInsights/>
            </>
          ) : null}
        </BaseApp>
      </>
    )
  }
})
