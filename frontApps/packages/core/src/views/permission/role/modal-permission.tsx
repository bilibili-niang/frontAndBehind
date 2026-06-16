import { ref } from 'vue'
import { Modal, Tree, Button, message } from '@pkg/ui'
import { getPermissionList, getRolePermissions, assignPermissionsToRole, type Permission } from '../../../api/permission'

interface TreeNode {
  title: string
  key: string
  children?: TreeNode[]
  type?: string
}

export function useAssignPermissionModal() {
  const visible = ref(false)
  const loading = ref(false)
  const currentRoleId = ref('')
  const currentRoleName = ref('')
  const allPermissions = ref<Permission[]>([])
  const checkedKeys = ref<string[]>([])
  const treeData = ref<TreeNode[]>([])

  const loadPermissions = async () => {
    loading.value = true
    try {
      const [perms, rolePerms] = await Promise.all([
        getPermissionList(),
        getRolePermissions(currentRoleId.value)
      ])
      allPermissions.value = perms
      // 按 type 分组构建树
      const menuPerms = perms.filter(p => p.type === 'menu')
      const buttonPerms = perms.filter(p => p.type === 'button')

      treeData.value = [
        {
          title: '菜单权限',
          key: 'menu',
          children: menuPerms.map(p => ({
            title: p.displayName,
            key: p.id,
            type: p.type
          }))
        },
        {
          title: '按钮权限',
          key: 'button',
          children: buttonPerms.map(p => ({
            title: p.displayName,
            key: p.id,
            type: p.type
          }))
        }
      ]

      // 设置已选中的权限
      checkedKeys.value = rolePerms.map((p: Permission) => p.id)
    } catch (e: any) {
      message.error('加载权限列表失败')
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
      // 收集所有叶子节点的选中 key（不包括分组节点）
      const selectedIds = checkedKeys.value.filter(key =>
        !['menu', 'button'].includes(key)
      )
      await assignPermissionsToRole({
        roleId: currentRoleId.value,
        permissionIds: selectedIds
      })
      message.success('分配权限成功')
      close()
    } catch (e: any) {
      message.error(e?.message || '分配权限失败')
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
        <div style={{ maxHeight: '400px', overflow: 'auto' }}>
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
