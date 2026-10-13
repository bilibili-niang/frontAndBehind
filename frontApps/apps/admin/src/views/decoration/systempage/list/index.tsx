import { defineAsyncComponent } from 'vue'
// 装修库按需加载（2026-10-13 性能优化③）：eager routeMeta 会把本视图模块拖进入口，
// 异步包装后入口只留薄壳，装修库整包仅进入本页时才加载
const systemList = defineAsyncComponent(() => import('@pkg/decoration').then(m => ({ default: m.systemList })))
import type { RouteMeta } from '@/router/routeMeta'
import { ROUTE_META_PURE } from '@pkg/core'


export const routeMeta: RouteMeta = {
  title: '系统页面管理',
  description: '管理系统预设页面，自定义页面内容和样式。',
  keywords: ['系统页面', '页面模板'],
  hideInMenu: false,
  keepAlive: true,
  // 是否隐藏侧边菜单
  [ROUTE_META_PURE]: false,
  order: 1,
  role: 'admin'
}
