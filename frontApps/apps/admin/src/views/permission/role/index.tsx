import { defineComponent } from 'vue'
import { RolePage } from '@pkg/core'

export const routeMeta = {
  title: '角色管理',
  description: '创建、编辑、删除系统角色，分配功能与接口权限。',
  keywords: ['角色管理', 'RBAC'],
  requiresAuth: true,
  order: 801,
  role: 'admin',
  permission: 'permission:role'
}

export default defineComponent({
  name: 'PermissionRolePage',
  setup() {
    return () => <RolePage />
  }
})
