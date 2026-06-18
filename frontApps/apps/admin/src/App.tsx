import { BaseApp, useLoginGuard } from '@pkg/core'
import { defineComponent, onMounted } from 'vue'
import { RouterView } from 'vue-router'
import { Analytics } from '@vercel/analytics/vue'
import '@pkg/styles'
import './app.scss'
import { initTheme } from '@/composables/theme'
import { createDebugLogger, DebugPanel } from '@pkg/debug'
import { SpeedInsights } from "@vercel/speed-insights/vue"
import { openLoginModal, waitForLogin } from '@/composables/authFlow'
import type { LoginRequiredEvent } from '@pkg/core'
import TestConnectionButton from '@/components/TestConnectionButton'

export default defineComponent({
  name: 'App',
  setup() {
    // 初始化主题（优先本地存储；否则跟随系统偏好）
    initTheme()

    // 监听登录请求事件
    useLoginGuard()
    const { requireLogin: _ } = useLoginGuard()
    // 监听 login-required 事件，由 useLoginGuard 发出
    import('@pkg/core/src/utils/emitter').then(({ default: emitter }) => {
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
          {/* 调试工具面板：仅开发模式可见，避免生产环境暴露调试入口 */}
          {import.meta.env.DEV ? <DebugPanel /> : null}
          {/* Vercel Web Analytics：自动跟踪 SPA 路由变化，仅在生产构建上报 */}
          <Analytics mode="auto" />
          <SpeedInsights/>
          {/* 全局测试按钮：所有页面可见 */}
          <TestConnectionButton />
        </BaseApp>
      </>
    )
  }
})
