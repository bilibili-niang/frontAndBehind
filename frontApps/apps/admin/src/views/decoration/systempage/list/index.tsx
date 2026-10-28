import type { RouteMeta } from '@/router/routeMeta'
import { ROUTE_META_PURE } from '@pkg/core'

// 装修域页面路由组件改由 router/auto.ts 的 nativeLazyComponents 提供（vue-router 原生懒加载），
// 本文件仅保留 routeMeta 供 eager 收集（菜单/守卫语义），default 不再被渲染。
// 历史坑见 auto.ts nativeLazyComponents 注释（defineAsyncComponent 在 dev 下解析后不触发重渲染）。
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
