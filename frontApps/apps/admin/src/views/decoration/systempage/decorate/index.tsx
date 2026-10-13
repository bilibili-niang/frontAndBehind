import { defineAsyncComponent } from 'vue'
// 装修库按需加载（2026-10-13 性能优化③）：eager routeMeta 会把本视图模块拖进入口，
// 异步包装后入口只留薄壳，装修库整包仅进入本页时才加载
const systemPageDecorate = defineAsyncComponent(() => import('@pkg/decoration').then(m => ({ default: m.systemPageDecorate })))
import type { RouteMeta } from '@/router/routeMeta'
import { ROUTE_META_PURE } from '@pkg/core'


export const routeMeta: RouteMeta = {
  title: '系统页面装修',
  hideInMenu: true,
  // 纯界面模式：进入装修页时隐藏布局与菜单
  [ROUTE_META_PURE]: true,
  order: 1001,
  role: 'admin'
}