import type { RouteMeta } from '@/router/routeMeta'
import AccountTable from '@pkg/core/src/views/account/index'

export const routeMeta: RouteMeta = {
  title: '账号配置',
  order: 1000,
  role: 'admin'
}

export default AccountTable