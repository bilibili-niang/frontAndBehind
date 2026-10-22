import { defineAsyncComponent, defineComponent } from 'vue'
// 装修列表
import { RouteMeta } from '@/router/routeMeta'
import './index.scss'
// 装修库按需加载（2026-10-13 性能优化③）：eager routeMeta 会把本视图模块拖进入口，
// 异步包装后入口只留薄壳，装修库整包仅进入本页时才加载。
// 2026-10-21 自测：dev（vite + Windows 映射盘 @fs 动态 import）挂起白屏，生产 Linux 正常——
// 补 loading/error 分支让失败可见（不再整页白屏）；生产复核以线上为准
const NavigationList = defineAsyncComponent({
  loader: () => import('@pkg/decoration').then(m => ({ default: m.navigationList })),
  loadingComponent: () => <div class="decoration-async-hint">装修库加载中…</div>,
  errorComponent: () => <div class="decoration-async-hint decoration-async-hint--error">装修库加载失败（dev 映射盘已知问题，生产正常）</div>,
  onError: (e) => { console.error('[decoration/list] 异步组件加载失败:', e) }
})

export const routeMeta: RouteMeta = {
  title: '导航管理',
  keepAlive: true,
  order: 3,
  role: 'admin'
}

export default defineComponent({
  name: 'DecorationNavigationList',
  setup() {
    return () => <NavigationList />
  }
})
