import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import AccountPage from '@pkg/core/src/views/permission/account'

export const routeMeta: RouteMeta = {
  title: '账号管理 - Fight4Beauty',
  description: '管理系统用户账号，支持创建、编辑、禁用、删除用户。',
  keywords: ['账号管理', '用户管理', '用户列表', 'Fight4Beauty'],
  requiresAuth: true,
  order: 805
}

export default defineComponent({
  name: 'PermissionAccountPage',
  setup() {
    return () => <AccountPage/>
  }
})
