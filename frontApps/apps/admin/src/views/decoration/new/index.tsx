import { defineAsyncComponent } from 'vue'
// 装修库按需加载（2026-10-13 性能优化③）：eager routeMeta 会把本视图模块拖进入口，
// 异步包装后入口只留薄壳，装修库整包仅进入本页时才加载
const decorationNew = defineAsyncComponent(() => import('@pkg/decoration').then(m => ({ default: m.decorationNew })))
import type { RouteMeta } from '@/router/routeMeta'
import { ROUTE_META_PURE } from '@pkg/core'


export const routeMeta: RouteMeta = {
  title: '新建装修页面',
  hideInMenu: true,
  // 是否隐藏侧边菜单
  [ROUTE_META_PURE]: true,
  order: 1000,
  role: 'admin'
}
