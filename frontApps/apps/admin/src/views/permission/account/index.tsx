import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import AccountPage from '@pkg/core/src/views/permission/account'

export const routeMeta: RouteMeta = {
  title: '账号管理',
  requiresAuth: true,
  order: 805
}

export default defineComponent({
  name: 'PermissionAccountPage',
  setup() {
    return () => <AccountPage/>
  }
})
