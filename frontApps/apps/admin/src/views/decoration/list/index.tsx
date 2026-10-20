import { defineAsyncComponent, defineComponent, h } from 'vue'
// 装修列表
import { RouteMeta } from '@/router/routeMeta'
// 装修库按需加载（2026-10-13 性能优化③）：eager routeMeta 会把本视图模块拖进入口，
// 异步包装后入口只留薄壳，装修库整包仅进入本页时才加载。
// 2026-10-21 自测发现整页白屏且无 console 错误——补 loading/error 分支让失败可见
const navigationList = defineAsyncComponent({
  loader: () => import('@pkg/decoration').then(m => ({ default: m.navigationList })),
  onError: (e) => { console.error('[decoration/list] 异步组件加载失败:', e) },
  loadingComponent: () => h('div', { style: 'padding:24px;color:var(--color-text-secondary)' }, '装修库加载中…'),
  errorComponent: () => h('div', { style: 'padding:24px;color:var(--ice-color-error,#e5484d)' }, '装修库加载失败（详情见控制台）')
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
    return () => h(navigationList)
  }
})
