// 账号管理（权限管理 → 账号管理）
// 操作列全部通过 useCrud 暴露的 onCreate / onUpdate / onToggleStatus / onRemove 调用
import { defineComponent, ref } from 'vue'
import useCrud from '../../../hooks/useCrud'
import useModal from '../../../hooks/useModal'
import { useSearchTable, useTableAction } from '../../../components/search-table'
import { Button, Tag, Input, message } from '@pkg/ui'
import {
  $accountCreate,
  $accountUpdate,
  $accountDelete,
  $accountUpdateStatus,
  $accountResetPassword
} from '../../../api/account'
import { COMMON_STATUS_ON, COMMON_STATUS_OFF } from '../../../constants'
import './index.scss'

interface AccountRecord {
  id: string
  userName: string
  phoneNumber: string | null
  email: string | null
  roleId: string | number | null
  roles?: { id: string; name: string; displayName?: string }[]
  isAdmin: boolean | number
  status: number
  createdAt: string
}

export default defineComponent({
  name: 'PermissionAccount',
  setup() {
    // useCrud 必须先于 useSearchTable 声明，否则操作列闭包引用不到 onCreate / onUpdate
    const { onCreate, onUpdate, onToggleStatus, onRemove } = useCrud<AccountRecord & { password?: string }>({
      title: '账号',
      defaultValue: () => ({
        id: '',
        userName: '',
        phoneNumber: '',
        email: '',
        roleId: 1,
        isAdmin: false,
        status: COMMON_STATUS_ON,
        createdAt: '',
        password: ''
      }),
      schema: (type) => ({
        type: 'object',
        properties: {
          userName: {
            title: '账号名称',
            type: 'string',
            required: true,
            config: {
              placeholder: '请输入账号名称（2-10 位）'
            }
          },
          phoneNumber: {
            title: '手机号',
            type: 'string',
            required: true,
            config: {
              placeholder: '请输入 11 位手机号'
            }
          },
          email: {
            title: '邮箱',
            type: 'string',
            // 后端 /api/user/create 不接受 email，新建时隐藏；编辑可改
            hidden: type === 'create',
            config: {
              placeholder: '请输入邮箱（可选）'
            }
          },
          roleId: {
            title: '角色 ID',
            type: 'number',
            // 后端 /api/user/create 不接受 roleId；通过专用接口（POST /api/role/assign）维护
            hidden: true,
            config: {
              placeholder: '默认 1（普通用户）'
            }
          },
          password: {
            title: '初始密码',
            type: 'string',
            required: type === 'create',
            // 编辑时隐藏密码字段；如需重置请走「重置密码」按钮
            hidden: type === 'update',
            config: {
              placeholder: '请输入初始密码'
            }
          }
        }
      }),
      onCreate: (value) =>
        $accountCreate({
          userName: value.userName,
          password: value.password,
          phoneNumber: value.phoneNumber ?? undefined
        }),
      onCreateSuccess: () => refresh(),
      onUpdate: (value) =>
        $accountUpdate(value.id, {
          userName: value.userName,
          phoneNumber: value.phoneNumber ?? undefined,
          email: value.email ?? undefined
        }),
      onUpdateSuccess: () => refresh()
    })

    // 重置密码：useCrud 五件事不包含此场景，使用 useModal 自定义小弹窗
    const openResetPasswordModal = (record: AccountRecord) => {
      const newPassword = ref('')
      useModal({
        title: `重置「${record.userName}」的密码`,
        width: 420,
        okText: '确认重置',
        content: () => (
          <Input
            v-model:value={newPassword.value}
            type="password"
            placeholder="请输入新密码"
            autocomplete="new-password"
          />
        ),
        onOk: async () => {
          if (!newPassword.value) {
            message.warning('请输入新密码')
            return Promise.reject(new Error('empty password'))
          }
          const res: any = await $accountResetPassword(record.id, { password: newPassword.value })
          if (res?.code === 200 || res?.success) {
            message.success(res?.msg || '重置密码成功')
            return Promise.resolve()
          }
          message.error(res?.msg || '重置密码失败')
          return Promise.reject(res)
        }
      })
    }

    const { Table, refresh } = useSearchTable({
      title: '账号管理',
      requestURL: '/api/user/list',
      toolbar: (
        <Button type="primary" onClick={() => onCreate()}>
          添加账号
        </Button>
      ),
      filter: {
        list: [
          {
            key: 'userName',
            label: '账号名称',
            type: 'input',
            fixed: true
          }
        ]
      },
      table: {
        columns: [
          {
            title: '账号名称',
            dataIndex: 'userName',
            width: 120
          },
          {
            title: '手机号',
            dataIndex: 'phoneNumber',
            width: 130,
            customRender: ({ text }) => text || '-'
          },
          {
            title: '邮箱',
            dataIndex: 'email',
            width: 200,
            customRender: ({ text }) => text || '-'
          },
          {
            title: '角色',
            dataIndex: 'roles',
            width: 180,
            customRender: ({ text }: { text: any[] }) => {
              if (!text || text.length === 0) {
                return <span class="role-cell-empty">-</span>
              }
              const visible = text.slice(0, 2)
              const rest = text.length > 2 ? text.length - 2 : 0
              return (
                <div class="role-tag-list">
                  {visible.map((role: any) => (
                    <Tag color={role.id === 'admin-role-id' ? 'primary' : 'default'} key={role.id}>
                      {role.displayName || role.name}
                    </Tag>
                  ))}
                  {rest > 0 && <Tag class="role-more-tag">+{rest}</Tag>}
                </div>
              )
            }
          },
          {
            title: '类型',
            dataIndex: 'isAdmin',
            width: 90,
            customRender: ({ record }) => {
              const isAdmin = record.isAdmin === true || record.isAdmin === 1
              return <Tag color={isAdmin ? 'primary' : 'default'}>{isAdmin ? '管理员' : '普通'}</Tag>
            }
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 90,
            customRender: ({ text }) => (
              <Tag color={text === COMMON_STATUS_ON ? 'success' : 'default'}>
                {text === COMMON_STATUS_ON ? '启用' : '禁用'}
              </Tag>
            )
          },
          {
            title: '创建时间',
            dataIndex: 'createdAt',
            width: 180
          },
          {
            title: '操作',
            width: 260,
            fixed: 'right',
            customRender: ({ record }: { record: AccountRecord }) => {
              const isAdmin = record.isAdmin === true || record.isAdmin === 1
              return useTableAction({
                list: [
                  {
                    title: '编辑',
                    type: 'default',
                    disabled: isAdmin,
                    onClick: () => onUpdate(record as any)
                  },
                  {
                    title: record.status === COMMON_STATUS_ON ? '禁用' : '启用',
                    type: record.status === COMMON_STATUS_ON ? 'danger' : 'default',
                    disabled: isAdmin,
                    onClick: () =>
                      onToggleStatus(
                        record.status as 0 | 1,
                        (next) => $accountUpdateStatus({ id: record.id, status: next as 0 | 1 }),
                        () => refresh()
                      )
                  },
                  {
                    title: '重置密码',
                    type: 'default',
                    disabled: isAdmin,
                    onClick: () => openResetPasswordModal(record)
                  },
                  {
                    title: '删除',
                    type: 'danger',
                    disabled: isAdmin,
                    onClick: () =>
                      onRemove(
                        () => $accountDelete(record.id),
                        () => refresh()
                      )
                  }
                ]
              })
            }
          }
        ]
      }
    })

    return () => <Table/>
  }
})
