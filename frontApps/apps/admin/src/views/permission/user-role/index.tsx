import { defineComponent } from 'vue'
import { UserRolePage } from '@pkg/core'

export const routeMeta = {
  title: '用户分配',
  requiresAuth: true,
  order: 804,
  role: 'admin',
  permission: 'permission:user-role',
  // §7.2 下架旧穿梭框交互：分配角色的唯一入口收敛到「账号管理」编辑弹窗（多选下拉）。
  // 路由保留（收藏夹/标签页不死链），菜单隐藏一个迭代后删除本页
  hideInMenu: true
}

export default defineComponent({
  name: 'PermissionUserRolePage',
  setup() {
    return () => <UserRolePage />
  }
})
