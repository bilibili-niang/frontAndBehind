// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开
import { ref } from 'vue'
import { Modal, Tree } from '@pkg/ui'
import { request } from '@pkg/core'
import { reqResolve } from '@pkg/utils'
import { type Permission } from '../../../api/permission'
import './modal-permission.scss'

interface TreeNode {
  title: string
  key: string
  children?: TreeNode[]
  type?: string
}

/**
 * 可被分配的权限分组（与 Permission.type 联合类型对齐）
 * 后续若 Permission.type 扩展，只需要在这里添加对应 key
 */
type GroupType = Permission['type']
const ALL_GROUP_TYPES: GroupType[] = ['menu', 'button', 'api', 'data']

export function useAssignPermissionModal() {
  const visible = ref(false)
  const loading = ref(false)
  const currentRoleId = ref('')
  const currentRoleName = ref('')
  const allPermissions = ref<Permission[]>([])
  const checkedKeys = ref<string[]>([])
  const treeData = ref<TreeNode[]>([])
  // 派生：当前 treeData 中所有分组 key（用于过滤叶子节点选中项）
  const groupKeys = ref<Set<string>>(new Set())

  const loadPermissions = async () => {
    loading.value = true
    try {
      // 后端 /api/permission/list 与 /api/role/permission/:roleId
      // 通过 request 直接调用以便 reqResolve 能正确识别 success 字段
      const [permsRes, rolePermsRes] = await Promise.all([
        reqResolve<Permission[]>(request.get('/api/permission/list') as any),
        reqResolve<Permission[]>(request.get(`/api/role/permission/${currentRoleId.value}`) as any)
      ])
      const perms = (permsRes.getData() as any) || []
      const rolePerms = (rolePermsRes.getData() as any) || []

      allPermissions.value = perms

      // 按 type 分组构建树；动态生成 groupKeys（不硬编码 ['menu','button']）
      const groups = new Set<string>()
      const groupsTree: TreeNode[] = []
      ALL_GROUP_TYPES.forEach((type) => {
        const list = perms.filter((p: Permission) => p.type === type)
        if (list.length === 0) return
        groups.add(type)
        groupsTree.push({
          title: GROUP_LABEL_MAP[type] || type,
          key: type,
          children: list.map((p: Permission) => ({
            title: p.displayName,
            key: p.id,
            type: p.type
          }))
        })
      })
      groupKeys.value = groups
      treeData.value = groupsTree

      // 设置已选中的权限
      checkedKeys.value = rolePerms.map((p: Permission) => p.id)
    } catch (e: any) {
      // reqResolve 失败时已经在内部 toast 过,这里仅做兜底
      console.error('[useAssignPermissionModal] 加载权限列表失败', e)
    } finally {
      loading.value = false
    }
  }

  const open = async (roleId: string, roleName: string) => {
    currentRoleId.value = roleId
    currentRoleName.value = roleName || '未知角色'
    visible.value = true
    await loadPermissions()
  }

  const close = () => {
    visible.value = false
    currentRoleId.value = ''
    currentRoleName.value = ''
    checkedKeys.value = []
  }

  const handleOk = async () => {
    loading.value = true
    try {
      // 收集所有叶子节点的选中 key(排除分组节点)
      const selectedIds = checkedKeys.value.filter(
        (key) => !groupKeys.value.has(key)
      )
      await reqResolve(
        request.post('/api/role/permission', {
          roleId: currentRoleId.value,
          permissionIds: selectedIds
        }) as any
      ).reqToast({ successMsg: '分配权限成功', errorMsg: '分配权限失败' })
      close()
    } catch (e: any) {
      // reqToast 已处理错误提示
      console.error('[useAssignPermissionModal] 分配权限失败', e)
    } finally {
      loading.value = false
    }
  }

  const render = () => {
    return (
      <Modal
        v-model:open={visible.value}
        title={`分配权限 - ${currentRoleName.value}`}
        width={500}
        loading={loading.value}
        onOk={handleOk}
        onCancel={close}
      >
        <div class="perm-tree-wrap">
          <Tree
            checkable
            v-model:checkedKeys={checkedKeys.value}
            treeData={treeData.value}
            fieldNames={{ title: 'title', key: 'key', children: 'children' }}
          />
        </div>
      </Modal>
    )
  }

  return { open, close, render }
}

const GROUP_LABEL_MAP: Record<GroupType, string> = {
  menu: '菜单权限',
  button: '按钮权限',
  api: '接口权限',
  data: '数据权限'
}
