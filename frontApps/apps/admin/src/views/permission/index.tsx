import { defineComponent } from 'vue'
import { RouterView } from 'vue-router'

export const routeMeta = {
  title: '权限管理 - Fight4Beauty',
  description: '管理系统用户、角色、权限分配，精细化控制不同用户的访问权限。',
  keywords: ['权限管理', '用户管理', '角色管理', 'RBAC', 'Fight4Beauty'],
  requiresAuth: true,
  order: 800,
  icon: 'data-user',
  permission: 'permission:list'
}

export default defineComponent({
  name: 'PermissionIndexPage',
  setup() {
    return () => <RouterView />
  }
})
