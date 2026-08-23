import { defineComponent } from 'vue'
import RolePage from '@pkg/core/src/views/permission/role'

export const routeMeta = {
  title: '角色管理 - Fight4Beauty',
  description: '创建、编辑、删除系统角色，配置角色对应的权限集合。',
  keywords: ['角色管理', 'RBAC', '权限配置', 'Fight4Beauty'],
  requiresAuth: true,
  order: 801,
  permission: 'role:list'
}

export default defineComponent({
  name: 'PermissionRolePage',
  setup() {
    return () => <RolePage />
  }
})
