<template>
  <slot v-if="allowed" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePermission } from '@/composables/usePermission'

/**
 * 权限控制组件
 * 根据 permission / role props 决定是否渲染默认插槽内容。
 *
 * 使用示例:
 * ```vue
 * <Permission permission="user:create">
 *   <Button @click="onCreate">新建用户</Button>
 * </Permission>
 *
 * <!-- 数组 + mode:all,必须同时拥有全部权限才显示 -->
 * <Permission :permission="['user:edit', 'user:delete']" mode="all">
 *   <Button>批量操作</Button>
 * </Permission>
 *
 * <!-- 仅角色控制 -->
 * <Permission role="admin">
 *   <span>管理员可见</span>
 * </Permission>
 * ```
 */
const props = defineProps<{
  /** 权限标识,字符串或字符串数组 */
  permission?: string | string[]
  /** 角色标识,字符串或字符串数组 */
  role?: string | string[]
  /** 校验模式:any(任一命中)/ all(全部命中),默认 any */
  mode?: 'all' | 'any'
}>()

const { hasPermission } = usePermission()

const allowed = computed(() => {
  const mode = props.mode ?? 'any'

  const check = (list: string[] | undefined) => {
    if (!list || list.length === 0) return true
    return mode === 'all'
      ? list.every(p => hasPermission(p))
      : list.some(p => hasPermission(p))
  }

  const permList = Array.isArray(props.permission)
    ? props.permission
    : props.permission
      ? [props.permission]
      : undefined

  const roleList = Array.isArray(props.role)
    ? props.role
    : props.role
      ? [props.role]
      : undefined

  return check(permList) && check(roleList)
})
</script>

<style scoped lang="scss">
@import './index.scss';
</style>
