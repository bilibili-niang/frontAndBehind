import type { RouteMeta } from '@/router/routeMeta'
import ShopTable from '../../../../../../packages/core/src/views/shop'

export const routeMeta: RouteMeta = {
  title: '门店管理',
  order: 1000,
  permission: 'shop:list'
}

export default ShopTable