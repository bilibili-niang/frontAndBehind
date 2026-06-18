// 账号管理页面
import { defineComponent, ref, computed } from 'vue'
import { useSearchTable, useTableAction } from '../../components/search-table'
import { STATUS_OPTIONS } from '@pkg/config'
import { Button, Tag, message, Modal } from '@pkg/ui'
import { onCreate, onUpdate } from './modal'
import {
  $accountCreate,
  $accountDelete,
  $accountUpdateStatus,
  $accountResetPassword,
  $accountUpdateRole,
  $accountDetail
} from '../../api/account'
import { getRoleList, type Role } from '../../api/permission'
import { commonDelete, reqResolve } from '@pkg/utils'
import './style.scss'

export default defineComponent({
  name: 'AccountManage',
  setup() {
    const selectedRowKeys = ref<string[]>([])
    const selectedRows = ref<any[]>([])
    const detailVisible = ref(false)
    const detailRecord = ref<any>(null)
    const detailLoading = ref(false)
    const roleList = ref<Role[]>([])
    const assignRoleVisible = ref(false)
    const assignRoleTarget = ref<any>(null)
    const assignRoleSelectedIds = ref<string[]>([])
    const resetPwdVisible = ref(false)
    const resetPwdTarget = ref<any>(null)
    const resetPwdValue = ref('')

    const {
      Table,
      refresh
    } = useSearchTable({
      title: '账号管理',
      requestURL: '/api/user/list',
      toolbar: <Button
        type="primary"
        onClick={() => {
          onCreate(data => $accountCreate(data), refresh)
        }}
      >
        添加账号
      </Button>,
      filter: {
        list: [
          {
            key: 'userName',
            label: '账号名称',
            type: 'input',
            fixed: true
          },
          {
            key: 'status',
            label: '状态',
            type: 'select',
            options: STATUS_OPTIONS,
            fixed: false
          }
        ]
      },
      table: {
        columns: [
          {
            title: '账号名称',
            dataIndex: 'userName',
            width: 110
          },
          {
            title: '账号',
            dataIndex: 'phoneNumber',
            width: 130,
            customRender: ({ record }) => record.phoneNumber || <span class="text-tertiary">—</span>
          },
          {
            title: '邮箱',
            dataIndex: 'email',
            width: 180,
            customRender: ({ record }) => record.email || <span class="text-tertiary">—</span>
          },
          {
            title: '角色',
            dataIndex: 'roleId',
            width: 100,
            customRender: ({ record }) => {
              if (record.isAdmin === true || record.isAdmin === 1) {
                return <Tag color="blue">管理员</Tag>
              }
              return record.roleName
                ? <Tag>{record.roleName}</Tag>
                : <span class="text-tertiary">未分配</span>
            }
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 90,
            customRender: ({ record }) => {
              const opt = STATUS_OPTIONS.find(s => s.value === record.status)
              return <Tag color={opt?.color}>{opt?.label ?? '—'}</Tag>
            }
          },
          {
            title: '创建时间',
            dataIndex: 'createdAt',
            width: 170,
            customRender: ({ record }) =>
              record.createdAt
                ? new Date(record.createdAt).toLocaleString('zh-CN')
                : '—'
          },
          {
            title: '操作',
            width: 240,
            fixed: 'right',
            customRender: ({ record }) => {
              const isAdmin = record.isAdmin === true || record.isAdmin === 1
              return useTableAction({
                list: [
                  {
                    title: '详情',
                    onClick: () => openDetail(record)
                  },
                  {
                    title: '编辑',
                    disabled: isAdmin,
                    onClick: () =>
                      onUpdate(
                        { ...record, isEditor: true },
                        data => $accountCreate(data),
                        refresh
                      )
                  },
                  {
                    title: '分配角色',
                    disabled: isAdmin,
                    onClick: () => openAssignRole(record)
                  },
                  {
                    title: '重置密码',
                    onClick: () => openResetPassword(record)
                  },
                  {
                    title: '禁用',
                    type: 'danger',
                    disabled: isAdmin,
                    show: record.status !== 0,
                    onClick: () => toggleStatus(record, 0)
                  },
                  {
                    title: '启用',
                    disabled: isAdmin,
                    show: record.status === 0,
                    onClick: () => toggleStatus(record, 1)
                  },
                  {
                    title: '删除',
                    type: 'danger',
                    disabled: isAdmin,
                    onClick: () =>
                      commonDelete(
                        { id: record.id, name: record.userName },
                        (id: string) => $accountDelete(id),
                        refresh
                      )
                  }
                ]
              })
            }
          }
        ]
      }
    })

    const selectedCount = computed(() => selectedRowKeys.value.length)

    // ---- 批量操作 ----
    const batchEnable = async () => {
      if (!selectedCount.value) return
      Modal.confirm({
        title: '批量启用',
        content: `确定要启用选中的 ${selectedCount.value} 个账号吗？`,
        async onOk() {
          let ok = 0
          for (const id of selectedRowKeys.value) {
            try {
              const res: any = await $accountUpdateStatus({ id, status: 1 })
              if (res?.success || res?.code === 200) ok++
            } catch {
              // 忽略单条失败
            }
          }
          message.success(`已启用 ${ok} 个账号`)
          selectedRowKeys.value = []
          refresh()
        }
      })
    }

    const batchDisable = async () => {
      if (!selectedCount.value) return
      Modal.confirm({
        title: '批量禁用',
        content: `确定要禁用选中的 ${selectedCount.value} 个账号吗？`,
        async onOk() {
          let ok = 0
          for (const id of selectedRowKeys.value) {
            try {
              const res: any = await $accountUpdateStatus({ id, status: 0 })
              if (res?.success || res?.code === 200) ok++
            } catch {
              // 忽略单条失败
            }
          }
          message.success(`已禁用 ${ok} 个账号`)
          selectedRowKeys.value = []
          refresh()
        }
      })
    }

    const batchDelete = async () => {
      if (!selectedCount.value) return
      Modal.confirm({
        title: '批量删除',
        content: `确定要删除选中的 ${selectedCount.value} 个账号吗？此操作不可恢复`,
        async onOk() {
          let ok = 0
          for (const id of selectedRowKeys.value) {
            try {
              const res: any = await $accountDelete(id)
              if (res?.success || res?.code === 200) ok++
            } catch {
              // 忽略
            }
          }
          message.success(`已删除 ${ok} 个账号`)
          selectedRowKeys.value = []
          refresh()
        }
      })
    }

    // ---- 单个状态切换 ----
    const toggleStatus = async (record: any, status: 0 | 1) => {
      const action = status === 1 ? '启用' : '禁用'
      Modal.confirm({
        title: `确认${action}`,
        content: `确定要${action}账号「${record.userName}」吗？`,
        async onOk() {
          try {
            await reqResolve(
              $accountUpdateStatus({ id: record.id, status })
            ).reqToast({ showSuccess: false })
            message.success(`${action}成功`)
            refresh()
          } catch {
            // 错误由 reqToast 处理
          }
        }
      })
    }

    // ---- 详情 Modal（替代 Drawer，因 @pkg/ui 未导出 Drawer） ----
    const openDetail = async (record: any) => {
      detailVisible.value = true
      detailLoading.value = true
      detailRecord.value = record
      try {
        const detail: any = await $accountDetail(record.id)
        detailRecord.value = { ...record, ...detail }
      } catch {
        // 使用列表数据
      } finally {
        detailLoading.value = false
      }
    }

    // ---- 分配角色 ----
    const openAssignRole = async (record: any) => {
      assignRoleTarget.value = record
      assignRoleSelectedIds.value = record.roleId ? [record.roleId] : []
      assignRoleVisible.value = true
      if (roleList.value.length === 0) {
        try {
          const res: any = await getRoleList()
          roleList.value = (res?.records || res || []) as Role[]
        } catch {
          // 加载失败不影响弹窗显示
        }
      }
    }

    const submitAssignRole = async () => {
      const target = assignRoleTarget.value
      if (!target || assignRoleSelectedIds.value.length === 0) {
        message.warning('请选择至少一个角色')
        return
      }
      try {
        await reqResolve(
          $accountUpdateRole(target.id, { roleId: assignRoleSelectedIds.value[0] })
        ).reqToast({ successMsg: '分配成功', errorMsg: '分配失败' })
        assignRoleVisible.value = false
        refresh()
      } catch {
        // 错误由 reqToast 处理
      }
    }

    // ---- 重置密码 ----
    const openResetPassword = (record: any) => {
      resetPwdTarget.value = record
      resetPwdValue.value = generatePassword()
      resetPwdVisible.value = true
    }

    const generatePassword = () => {
      const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
      let pwd = ''
      for (let i = 0; i < 8; i++) {
        pwd += chars.charAt(Math.floor(Math.random() * chars.length))
      }
      return pwd
    }

    const submitResetPassword = async () => {
      const target = resetPwdTarget.value
      if (!target || !resetPwdValue.value) return
      if (resetPwdValue.value.length < 6) {
        message.warning('密码至少 6 位')
        return
      }
      try {
        await reqResolve(
          $accountResetPassword(target.id, { password: resetPwdValue.value })
        ).reqToast({ successMsg: '重置成功', errorMsg: '重置失败' })
        resetPwdVisible.value = false
      } catch {
        // 错误由 reqToast 处理
      }
    }

    return () => (
      <div class="account-manage-page">
        {/* 批量操作工具栏 */}
        {selectedCount.value > 0 && (
          <div class="account-manage__batch-bar">
            <span class="account-manage__batch-text">已选 {selectedCount.value} 项</span>
            <Button onClick={batchEnable}>批量启用</Button>
            <Button onClick={batchDisable}>批量禁用</Button>
            <Button type="danger" onClick={batchDelete}>批量删除</Button>
            <Button
              type="text"
              onClick={() => {
                selectedRowKeys.value = []
                selectedRows.value = []
              }}
            >
              取消选择
            </Button>
          </div>
        )}

        <Table
          rowSelection={{
            selectedRowKeys: selectedRowKeys.value,
            onChange: (keys: string[], rows: any[]) => {
              selectedRowKeys.value = keys as string[]
              selectedRows.value = rows
            },
            getCheckboxProps: (record: any) => ({
              disabled: record.isAdmin === true || record.isAdmin === 1
            })
          }}
        />

        {/* 详情 Modal */}
        <Modal
          visible={detailVisible.value}
          title="账号详情"
          width={560}
          footer={null}
          onCancel={() => (detailVisible.value = false)}
        >
          {detailLoading.value ? (
            <div class="account-manage__loading">加载中...</div>
          ) : detailRecord.value ? (
            <div class="account-manage__detail">
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">账号 ID</span>
                <span class="account-manage__detail-value">{detailRecord.value.id}</span>
              </div>
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">账号名称</span>
                <span class="account-manage__detail-value">{detailRecord.value.userName}</span>
              </div>
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">手机号</span>
                <span class="account-manage__detail-value">
                  {detailRecord.value.phoneNumber || <span class="text-tertiary">未绑定</span>}
                </span>
              </div>
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">邮箱</span>
                <span class="account-manage__detail-value">
                  {detailRecord.value.email || <span class="text-tertiary">未绑定</span>}
                </span>
              </div>
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">角色</span>
                <span class="account-manage__detail-value">
                  {detailRecord.value.isAdmin
                    ? <Tag color="blue">管理员</Tag>
                    : detailRecord.value.roleName || <span class="text-tertiary">未分配</span>}
                </span>
              </div>
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">状态</span>
                <span class="account-manage__detail-value">
                  <Tag color={STATUS_OPTIONS.find(s => s.value === detailRecord.value.status)?.color}>
                    {STATUS_OPTIONS.find(s => s.value === detailRecord.value.status)?.label}
                  </Tag>
                </span>
              </div>
              <div class="account-manage__detail-row">
                <span class="account-manage__detail-label">创建时间</span>
                <span class="account-manage__detail-value">
                  {detailRecord.value.createdAt
                    ? new Date(detailRecord.value.createdAt).toLocaleString('zh-CN')
                    : '—'}
                </span>
              </div>
            </div>
          ) : null}
        </Modal>

        {/* 分配角色弹窗 */}
        <Modal
          visible={assignRoleVisible.value}
          title={`为「${assignRoleTarget?.value?.userName}」分配角色`}
          width={420}
          onOk={submitAssignRole}
          onCancel={() => (assignRoleVisible.value = false)}
        >
          <div class="account-manage__role-list">
            {roleList.value.length === 0 && <div class="text-tertiary">加载中...</div>}
            {roleList.value.map(r => (
              <label key={r.id} class="account-manage__role-item">
                <input
                  type="radio"
                  name="role"
                  value={r.id}
                  checked={assignRoleSelectedIds.value[0] === r.id}
                  onChange={() => (assignRoleSelectedIds.value = [r.id])}
                />
                <span class="account-manage__role-name">{r.displayName || r.name}</span>
                {r.description && (
                  <span class="account-manage__role-desc">{r.description}</span>
                )}
              </label>
            ))}
          </div>
        </Modal>

        {/* 重置密码弹窗 */}
        <Modal
          visible={resetPwdVisible.value}
          title={`重置「${resetPwdTarget?.value?.userName}」的密码`}
          width={420}
          onOk={submitResetPassword}
          onCancel={() => (resetPwdVisible.value = false)}
        >
          <div class="account-manage__reset-pwd">
            <div class="account-manage__reset-pwd-label">新密码（至少 6 位）</div>
            <input
              class="account-manage__reset-pwd-input"
              type="text"
              value={resetPwdValue.value}
              onInput={(e: any) => (resetPwdValue.value = e.target.value)}
            />
            <Button
              size="small"
              onClick={() => (resetPwdValue.value = generatePassword())}
            >
              重新生成
            </Button>
          </div>
        </Modal>
      </div>
    )
  }
})
