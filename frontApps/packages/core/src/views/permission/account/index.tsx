// 账号管理（权限管理 → 账号管理）
// 操作列全部通过 useCrud 暴露的 onCreate / onUpdate / onToggleStatus / onRemove 调用
import { defineComponent, ref } from 'vue'
import useCrud from '../../../hooks/useCrud'
import useModal from '../../../hooks/useModal'
import { useSearchTable, useTableAction } from '../../../components/search-table'
import { Button, Tag, Input, message, Modal } from '@pkg/ui'
import {
  $accountCreate,
  $accountUpdate,
  $accountDelete,
  $accountUpdateStatus,
  $accountResetPassword,
  $accountUnbindGithub
} from '../../../api/account'
import { getRoleList, assignRolesToUser } from '../../../api/permission'
import { COMMON_STATUS_ON, COMMON_STATUS_OFF } from '../../../constants'
import './index.scss'

interface AccountRecord {
  id: string
  userName: string
  phoneNumber: string | null
  email: string | null
  roles?: { id: string; name: string; displayName?: string; status?: number }[]
  status: number
  createdAt: string
  githubId: number | null
  githubLogin: string | null
}

/** 管理员判定（双轨收敛 2026-11-19 §8.3）：isAdmin 数据列已删，由 user.roles 派生（含启用 admin 角色） */
const hasAdminRole = (record: AccountRecord): boolean =>
  (record.roles || []).some((r) => r.name === 'admin' && (r.status === undefined || r.status === 1))

/** 编辑表单态：roleIds 为多选角色（§7.2 随编辑表单一次提交） */
type AccountFormData = AccountRecord & { password?: string; roleIds?: string[] }

export default defineComponent({
  name: 'PermissionAccount',
  setup() {
    // 角色下拉候选项（页面加载即拉一次，供编辑弹窗多选）
    const roleOptions = ref<{ label: string; value: string }[]>([])
    getRoleList({ current: 1, size: 100 }).then((res) => {
      if (!res?.isSuccess?.()) return
      const records: Array<{ id: string; name: string; displayName?: string; status?: number }> =
        res.getData()?.records || []
      roleOptions.value = records.map((r) => ({
        label: `${r.displayName || r.name}${r.status !== 1 ? '（停用）' : ''}`,
        value: r.id
      }))
    })
    // 编辑回显基线：retrieve 时暂存原角色 id 集，提交时算 diff（无变动不发角色请求）
    let roleIdsBaseline: string[] = []

    // useCrud 必须先于 useSearchTable 声明，否则操作列闭包引用不到 onCreate / onUpdate
    const { onCreate, onUpdate, onToggleStatus, onRemove } = useCrud<AccountFormData>({
      title: '账号',
      defaultValue: () => ({
        id: '',
        userName: '',
        phoneNumber: '',
        email: '',
        status: COMMON_STATUS_ON,
        createdAt: '',
        password: '',
        githubId: null,
        githubLogin: null
      }),
      retrieve: (value) => {
        const record = value as AccountRecord
        roleIdsBaseline = (record.roles || []).map((r) => r.id)
        return { ...record, roleIds: [...roleIdsBaseline] } as AccountFormData
      },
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
            // 仅新建必填：存量用户大量 phone=null，update 也必填会把无手机号用户锁死在表单外
            // （2026-11-19 实测：编辑弹窗确定被「手机号必需」拦截，P2-2 角色分配无法提交）
            required: type === 'create',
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
            // 后端 /api/user/create 不接受 roleId；改由 roleIds 多选随编辑表单提交（POST /api/role/assign）
            hidden: true,
            config: {
              placeholder: '默认 1（普通用户）'
            }
          },
          roleIds: {
            title: '角色',
            type: 'array',
            // 编辑弹窗多选下拉（§7.2 去穿梭框）；新建时隐藏（创建后在列表编辑分配）
            hidden: type === 'create',
            widget: 'select',
            config: {
              mode: 'multiple',
              options: roleOptions.value,
              placeholder: '选择角色（可多选，不选 = 无角色）'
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
      onUpdate: async (value) => {
        // 先存资料；成功且角色有变化时再提交 diff（§7.2 一次提交、§8.2 走 POST /role/assign 唯一入口）
        // 空串 → undefined（不入请求体）：保留存量 null，不把 null 洗成 ''
        const res: any = await $accountUpdate(value.id, {
          userName: value.userName,
          phoneNumber: value.phoneNumber || undefined,
          email: value.email || undefined
        })
        if (!res || res.code !== 200) return res

        const nextIds: string[] = Array.isArray(value.roleIds) ? value.roleIds : []
        const changed =
          nextIds.length !== roleIdsBaseline.length ||
          nextIds.some((id) => !roleIdsBaseline.includes(id))
        if (changed) {
          // 角色保存失败：返回失败体走 useCrud 错误分支（区分文案，注明资料已保存）
          const roleRes: any = await assignRolesToUser({ userId: value.id, roleIds: nextIds })
          if (!roleRes || roleRes.code !== 200) {
            return {
              code: roleRes?.code || 500,
              msg: `${roleRes?.msg || '角色保存失败'}（账号资料已保存）`
            }
          }
        }
        return res
      },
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

    // 解绑 GitHub：管理侧代操作（自我解绑在安全设置页），确认后清绑定并刷新
    const confirmUnbindGithub = (record: AccountRecord) => {
      Modal.confirm({
        title: '确认解绑 GitHub',
        content: `解绑后「${record.userName}」将只能使用账号密码登录；若该账号为 GitHub 独立建号（gh_ 前缀），请先确认其密码可用。`,
        okText: '确认解绑',
        okType: 'danger',
        async onOk() {
          try {
            const res: any = await $accountUnbindGithub(record.id)
            if (res?.code === 200 || res?.success) {
              message.success(res?.msg || '已解绑')
              refresh()
              return Promise.resolve()
            }
            message.error(res?.msg || '解绑失败')
            return Promise.reject(res)
          } catch (e: any) {
            message.error(e?.message || '解绑失败')
            return Promise.reject(e)
          }
        }
      })
    }

    const { Table, refresh } = useSearchTable({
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
            dataIndex: 'roles',
            width: 90,
            customRender: ({ record }: { record: AccountRecord }) => {
              // 双轨收敛：由装配的 roles 派生管理员类型（isAdmin 列已删）
              const isAdmin = hasAdminRole(record)
              return <Tag color={isAdmin ? 'primary' : 'default'}>{isAdmin ? '管理员' : '普通'}</Tag>
            }
          },
          {
            title: '登录渠道',
            dataIndex: 'githubId',
            width: 160,
            customRender: ({ record }: { record: AccountRecord }) => {
              if (!record.githubId) {
                return <Tag>密码登录</Tag>
              }
              return (
                <span class="channel-cell">
                  <Tag color="primary">GitHub</Tag>
                  {record.githubLogin && <span class="channel-cell-login">{record.githubLogin}</span>}
                </span>
              )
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
              const isAdmin = hasAdminRole(record)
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
                    title: '解绑',
                    type: 'danger',
                    // useTableAction 只消费 hidden（show 字段无消费逻辑，勿用）
                    hidden: !record.githubId,
                    disabled: isAdmin,
                    onClick: () => confirmUnbindGithub(record)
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
