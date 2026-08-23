// 装修列表
import { RouteMeta } from '@/router/routeMeta'
import { navigationList } from '@pkg/decoration'

export default navigationList

export const routeMeta: RouteMeta = {
  title: '导航管理',
  keepAlive: true,
  order: 3,
  permission: 'decorate:list'
}
