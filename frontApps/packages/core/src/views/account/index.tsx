// 账号页面的管理
import { defineComponent } from 'vue'
import { useSearchTable, useTableAction } from '../../components/search-table'
import { STATUS_OPTIONS } from '@pkg/config'
import { Button, Tag, Switch, message, Modal } from '@pkg/ui'
import { onCreate, onUpdate } from './modal'
import { $accountCreate, $accountDelete, $accountUpdateStatus } from '../../api'
import { commonDelete } from '@pkg/utils'

export default defineComponent({
  name: 'componentName',
  props: {},
  emits: [''],
  setup(props, { emit }) {
    const {
      Table
      , refresh
    } = useSearchTable({
      requestURL: '/api/user/list',
      toolbar: <Button
        type="primary"
        onClick={() => {
          onCreate(data => {
            return $accountCreate(data)
          }, refresh)
        }}>添加账号</Button>,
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
            width: 100
          },
          {
            title: '账号',
            dataIndex: 'phoneNumber',
            width: 100
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 90,
            customRender: ({ record }) => {
              return (
                <Tag
                  color={STATUS_OPTIONS.find(item => item.value === record.status)?.color}
                >
                  {STATUS_OPTIONS.find(item => item.value === record.status)?.label}
                </Tag>
              )
            }
          },
          {
            title: '操作',
            customRender: ({ record }) => {
              // 双轨收敛（2026-11-19 §8.3）：isAdmin 列已删，由装配的 roles 派生
              const isAdmin = (record.roles || []).some(
                (r: { name: string; status?: number }) => r.name === 'admin' && (r.status === undefined || r.status === 1)
              )
              return useTableAction({
                list: [
                  {
                    title: '编辑',
                    type: 'default',
                    disabled: isAdmin,
                    onClick: () => {
                      onUpdate({
                          ...record,
                          isEditor: true
                        },
                        data => {
                          return $accountCreate(data)
                        },
                        refresh)
                    }
                  },
                  {
                    title: '禁用',
                    type: 'danger',
                    disabled: isAdmin,
                    show: record.status !== 0,
                    onClick: () => {
                      Modal.confirm({
                        title: '确认禁用',
                        content: `确定要禁用账号「${record.userName}」吗？`,
                        async onOk() {
                          try {
                            const res = await $accountUpdateStatus({ id: record.id, status: 0 })
                            if (res.success) {
                              message.success('禁用成功')
                              refresh()
                            } else {
                              message.error(res.msg || '禁用失败')
                            }
                          } catch (e: any) {
                            message.error(e?.message || '禁用失败')
                          }
                        }
                      })
                    }
                  },
                  {
                    title: '启用',
                    type: 'default',
                    disabled: isAdmin,
                    show: record.status === 0,
                    onClick: async () => {
                      try {
                        const res = await $accountUpdateStatus({ id: record.id, status: 1 })
                        if (res.success) {
                          message.success('启用成功')
                          refresh()
                        } else {
                          message.error(res.msg || '启用失败')
                        }
                      } catch (e: any) {
                        message.error(e?.message || '启用失败')
                      }
                    }
                  },
                  {
                    title: '删除',
                    type: 'danger',
                    disabled: isAdmin,
                    onClick: () => {
                      commonDelete({
                        id: record.id,
                        name: record.userName
                      }, (id: string) => $accountDelete(id), refresh)
                    }
                  }
                ]
              })
            }
          }
        ]
      }

    })

    return () => {
      return <Table/>
    }
  }
})

