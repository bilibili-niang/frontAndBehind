import { computed, defineComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Icon, Menu } from '@pkg/ui'
import { usePermissionStore } from '@pkg/core'
import { menuTree } from '@/router/auto'
import './style.scss'


export default defineComponent({
  name: 'SidebarMenu',
  setup() {
    const route = useRoute()
    const r = useRouter()
    const permissionStore = usePermissionStore()

    // 基于前端 routeMeta 自动生成的 menuTree，并按当前用户角色过滤（routeMeta.role）
    const displayTree = computed(() => {
      const matchRole = (item: { role?: string | string[] }) =>
        !item.role || permissionStore.hasRole(item.role)
      return menuTree
        .map((group: any) => ({
          ...group,
          children: (group.children || []).filter(
            (child: any) => !child.hidden && matchRole(child)
          )
        }))
        .filter((group: any) => matchRole(group) && (group.path || group.children.length > 0))
    })

    // 选中与展开状态
    const selectedKeys = computed(() => [route.path])
    const initialOpen = (() => {
      const activeGroup = displayTree.value.find((g: any) => g.children?.some((c: any) => c.path === route.path))
      return activeGroup ? [activeGroup.path || activeGroup.title] : []
    })()
    const openKeys = ref<string[]>(initialOpen as string[])
    watch(() => route.path, () => {
      const activeGroup = displayTree.value.find((g: any) => g.children?.some((c: any) => c.path === route.path))
      openKeys.value = activeGroup ? [activeGroup.path || activeGroup.title] : []
    })

    // 转换为 Ant Design Vue Menu 的 items(同时过滤 hidden 项)
    const items = computed(() =>
      displayTree.value.map((group: any) => {
        const key = group.path || group.title
        const children = (group.children || [])
          .filter((child: any) => !child.hidden)
          .map((child: any) => ({
            key: child.path!,
            label: child.title,
            icon: child.icon ? <Icon name={child.icon}/> : undefined
          }))
        if (children.length > 0) {
          return {
            key,
            label: group.title,
            icon: group.icon ? <Icon name={group.icon}/> : undefined,
            children
          }
        }
        return {
          key,
          label: group.title,
          icon: group.icon ? <Icon name={group.icon}/> : undefined
        }
      })
    )

    const onClick = (info: any) => {
      const key = info?.key
      if (typeof key === 'string' && key) {
        r.push(key)
      }
    }

    return () => (
      <div class="main-sidebar">
        <Menu
          mode="inline"
          items={items.value as any}
          selectedKeys={selectedKeys.value as any}
          openKeys={openKeys.value as any}
          onOpenChange={(keys: string[]) => (openKeys.value = keys)}
          onClick={onClick}
        />
      </div>
    )
  }
})