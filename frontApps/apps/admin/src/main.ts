import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './styles/common.scss'
import App from './App'
import router from './router'
import { useAuthStore } from '@/store/auth'
import { registerDecorationActions } from '@pkg/decoration'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

// 全局错误捕获：方便线上定位渲染期异常（仅记录，不弹 toast）
app.config.errorHandler = (err: any, instance: any, info: string) => {
  console.error('[GlobalError]', err, 'component:', instance?.$options?.name || instance?.type?.name, 'info:', info)
  if (typeof window !== 'undefined') {
    (window as any).__LAST_GLOBAL_ERROR__ = {
      message: err?.message,
      stack: err?.stack,
      component: instance?.$options?.name || instance?.type?.name,
      info,
      timestamp: Date.now()
    }
  }
}

// 显式从本地初始化登录态（若有）
const auth = useAuthStore()
auth.initFromLocal()
// 若已登录（刷新页面），异步加载权限数据，避免权限 store 为空导致路由跳 404
if (auth.isLogin) {
  auth.initPermission().catch(() => {})
}

// 注册装修相关动作，避免循环依赖导致未初始化
registerDecorationActions()

app.use(router)

// hash → history 深链兼容（2026-10-09 路由切 history）：历史分享的 /#/share/detail/xxx、/#/s/xxx 链接，
// 浏览器请求 / 后 vue-router（history 模式）不读 fragment，需手动转移到真实路径（含 query）
if (typeof window !== 'undefined' && window.location.hash.startsWith('#/')) {
  const legacyPath = window.location.hash.slice(1)
  if (legacyPath !== '/') void router.replace(legacyPath).catch(() => {})
}

// 已移除 notify 安装，改用 message.*
const vm = app.mount('#app')

// 标记应用已挂载，用于隐藏 index.html 中的 #app-loading
// 使用 rAF 确保样式与 DOM 更新后再标记；并提供定时兜底
requestAnimationFrame(() => {
  const el = document.getElementById('app')
  if (el && !el.hasAttribute('data-mounted')) {
    el.setAttribute('data-mounted', '')
  }
})
setTimeout(() => {
  const el = document.getElementById('app')
  if (el && !el.hasAttribute('data-mounted')) {
    el.setAttribute('data-mounted', '')
  }
}, 3000)
