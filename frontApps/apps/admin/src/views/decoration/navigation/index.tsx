// 装修列表
import { RouteMeta } from '@/router/routeMeta'
import { decorationList } from '@pkg/decoration'

export default decorationList

export const routeMeta: RouteMeta = {
  title: '装修列表 - Fight4Beauty',
  description: '查看和管理所有装修页面，支持新建、编辑、删除操作。',
  keywords: ['装修列表', '页面管理', 'Fight4Beauty'],
  keepAlive: true,
  order: 9,
  hideInMenu: true,
  permission: 'decorate:list'
}
