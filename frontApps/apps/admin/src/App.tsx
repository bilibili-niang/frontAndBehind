import { BaseApp } from '@pkg/core'
import { defineComponent, onMounted } from 'vue'
import { RouterView } from 'vue-router'
import '@pkg/styles'
import './app.scss'
import { initTheme } from '@/composables/theme'
import './styles/common.scss'
import { createDebugLogger, DebugPanel } from '@pkg/debug'
import { Analytics } from '@vercel/analytics/vue'

export default defineComponent({
  name: 'App',
  setup() {
    // 初始化主题（优先本地存储；否则跟随系统偏好）
    initTheme()

    // 初始化调试日志捕获
    onMounted(() => {
      createDebugLogger()
    })
    // DEBUG
    console.log("应用部署成功")
    return () => (
      <BaseApp>
        <RouterView/>
        <DebugPanel />
        <Analytics />
      </BaseApp>
    )
  },
})
