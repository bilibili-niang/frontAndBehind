import { systemList } from '@pkg/decoration'
import type { RouteMeta } from '@/router/routeMeta'
import { ROUTE_META_PURE } from '@pkg/core'

export default systemList

export const routeMeta: RouteMeta = {
  title: '系统页面管理 - Fight4Beauty',
  description: '管理系统预设页面，自定义页面内容和样式。',
  keywords: ['系统页面', '页面模板', 'Fight4Beauty'],
  hideInMenu: false,
  keepAlive: true,
  // 是否隐藏侧边菜单
  [ROUTE_META_PURE]: false,
  order: 1,
  permission: 'decorate:list'
}
