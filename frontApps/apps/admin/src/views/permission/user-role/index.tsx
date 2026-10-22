import { defineComponent } from 'vue'
import { UserRolePage } from '@pkg/core'

export const routeMeta = {
  title: '用户分配',
  requiresAuth: true,
  order: 804,
  role: 'admin'
}

export default defineComponent({
  name: 'PermissionUserRolePage',
  setup() {
    return () => <UserRolePage />
  }
})
