import {
  defineComponent
} from 'vue'
import {
  useSearchTable,
  useTableAction
} from '../../../components/search-table'
import {Button, Tag} from '@pkg/ui'
import {commonDelete} from '@pkg/utils'
import {
  createRole,
  updateRole,
  deleteRole,
  type CreateRoleData
} from '../../../api/permission'
import {onCreate, onUpdate} from './modal'
import openRolePermissionModal from './permModal'

export default defineComponent({
  name: 'PermissionRole',
  setup() {
    const {
      Table,
      refresh
    } = useSearchTable({
      requestURL: "/api/role/list",
      toolbar: (
        <Button
          type="primary"
          onClick={() => {
            onCreate(async (data: CreateRoleData) => {
              await createRole(data)
              refresh()
            })
          }}
        >
          添加角色
        </Button>
      ),
      table: {
        columns: [
          {
            title: '角色名称',
            dataIndex: 'name',
            width: 150
          },
          {
            title: '显示名称',
            dataIndex: 'displayName',
            width: 150
          },
          {
            title: '描述',
            dataIndex: 'description',
            ellipsis: true
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 100,
            customRender: ({text}) => {
              return (
                <Tag
                  color={text === 1 ? 'success' : 'default'}>
                  {text === 1 ? '启用' : '禁用'}
                </Tag>
              )
            }
          },
          {
            title: '默认角色',
            dataIndex: 'isDefault',
            width: 100,
            customRender: ({text}) => {
              return text ?
                <Tag color="blue">是</Tag> :
                <Tag>否</Tag>
            }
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
            customRender: ({record}) => {
              return useTableAction({
                list: [
                  {
                    title: '编辑',
                    type: 'default',
                    onClick: () => {
                      onUpdate(
                        record,
                        async (data: Partial<CreateRoleData>) => {
                          await updateRole(record.id, data)
                          refresh()
                        }
                      )
                    }
                  },
                  {
                    // 权限体系重建 P2-1：双 tab 权限树弹窗（加载失败不开窗，内部处理）
                    title: '权限分配',
                    type: 'default',
                    onClick: () => {
                      openRolePermissionModal(record, refresh)
                    }
                  },
                  {
                    title: '删除',
                    type: 'danger',
                    disabled: record.isDefault,
                    onClick: () => {
                      commonDelete(
                        {
                          id: record.id,
                          name: record.displayName
                        },
                        (id: string) => deleteRole(id),
                        refresh
                      )
                    }
                  }
                ]
              })
            }
          }
        ]
      }
    })

    return () => (
      <>
        <Table/>
      </>
    )
  }
})
