import { computed } from 'vue'
import { usePermissionStore } from '@pkg/core'

/**
 * 权限组合式 API
 * 提供响应式的权限/角色检查能力,组件中可直接使用 usePermission() 解构 hasPermission / hasRole
 *
 * 示例:
 * ```ts
 * const { hasPermission, hasRole, isLoaded, isAdmin } = usePermission()
 * const canCreate = hasPermission('user:create')
 * ```
 */
export function usePermission() {
  const store = usePermissionStore()

  const hasPermission = (permission: string | string[]) => store.hasPermission(permission)
  const hasRole = (role: string | string[]) => store.hasRole(role)
  const isLoaded = computed(() => store.isLoaded)
  const isAdmin = computed(() => store.isAdmin)

  return { hasPermission, hasRole, isLoaded, isAdmin, store }
}
