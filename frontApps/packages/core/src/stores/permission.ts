import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/**
 * 用户角色信息（角色制权限模型，2026-09 重构）
 *
 * 细粒度权限码已移除，访问控制只看角色：
 *   admin —— 后台管理；user/guest —— 登录可用的 C 端功能
 */
export interface UserRolesInfo {
  roles: string[]
}

/**
 * 权限 Store
 * 管理用户角色，供路由守卫、侧边栏过滤与角色指令消费
 */
const usePermissionStore = defineStore('PERMISSION', () => {
  // State
  const roles = ref<string[]>([])
  // 显式加载标记,避免「roles 数组长度恒等于 0 时误判未加载」
  const loaded = ref(false)

  // Getters
  /**
   * 是否已加载角色
   */
  const isLoaded = computed(() => loaded.value)

  /**
   * 是否为管理员
   */
  const isAdmin = computed(() => {
    return roles.value.includes('admin')
  })

  // Actions
  /**
   * 设置角色信息
   * @param data 角色信息
   */
  const setRoles = (data: UserRolesInfo) => {
    roles.value = data.roles || []
    loaded.value = true
  }

  /**
   * 兼容旧调用方的方法名（登录/刷新时由 auth store 调用）
   */
  const setPermissions = (data: UserRolesInfo) => {
    setRoles(data)
  }

  /**
   * 检查是否有指定角色（任一命中即通过；admin 拥有所有角色语义上的全量权限）
   */
  const hasRole = (role: string | string[]): boolean => {
    if (isAdmin.value) return true
    const rolesList = Array.isArray(role) ? role : [role]
    return rolesList.some(r => roles.value.includes(r))
  }

  /**
   * 清除角色信息
   */
  const clearPermissions = () => {
    roles.value = []
    loaded.value = false
  }

  return {
    // State
    roles,
    // Getters
    isLoaded,
    isAdmin,
    // Actions
    setRoles,
    setPermissions,
    hasRole,
    clearPermissions
  }
})

/**
 * 角色检查辅助函数
 * @param role 角色名称
 * @returns 是否有角色
 */
export const withRole = (role: string | string[]): boolean => {
  const permissionStore = usePermissionStore()
  return permissionStore.hasRole(role)
}

export default usePermissionStore
