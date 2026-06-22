import { defineComponent } from 'vue'
import { useSearchTable, useTableAction } from '../../../components/search-table'
import { Button, message, Tag } from '@pkg/ui'
import { $getRiskAlertList, $handleRiskAlert } from '../../../api/log'

const LEVEL_OPTIONS = [
  { value: 1, label: '低', color: 'blue' },
  { value: 2, label: '中', color: 'orange' },
  { value: 3, label: '高', color: 'red' }
]

export default defineComponent({
  name: 'RiskAlert',
  setup() {
    const { Table, refresh } = useSearchTable({
      title: '风险告警',
      requestURL: '/log/risk',
      request: $getRiskAlertList,
      filter: {
        list: [
          { key: 'userName', label: '用户', type: 'input', fixed: true },
          { key: 'ip', label: 'IP', type: 'input' }
        ]
      },
      table: {
        columns: [
          { title: '用户', dataIndex: 'userName', width: 140 },
          { title: '告警类型', dataIndex: 'type', width: 160 },
          { title: '告警描述', dataIndex: 'description', width: 240, ellipsis: true },
          { title: 'IP', dataIndex: 'ip', width: 140 },
          {
            title: '告警级别',
            dataIndex: 'level',
            width: 100,
            customRender: ({ text }) => {
              const item = LEVEL_OPTIONS.find((i) => i.value === text)
              return <Tag color={item?.color}>{item?.label ?? '-'}</Tag>
            }
          },
          {
            title: '状态',
            dataIndex: 'handled',
            width: 100,
            customRender: ({ text, record }) => {
              if (text) {
                return <Tag color="default">已处理（{record.handledBy || '-'}）</Tag>
              }
              return <Tag color="warning">待处理</Tag>
            }
          },
          { title: '处理时间', dataIndex: 'handledAt', width: 180, hidden: true },
          { title: '告警时间', dataIndex: 'createdAt', width: 180, fixed: 'right', sorter: true },
          {
            title: '操作',
            width: 120,
            fixed: 'right',
            customRender: ({ record }) => {
              if (record.handled) {
                return <span style="color:#999">-</span>
              }
              return useTableAction({
                list: [
                  {
                    title: '标记已处理',
                    type: 'primary',
                    onClick: async () => {
                      try {
                        await $handleRiskAlert(record.id)
                        message.success('已处理')
                        refresh()
                      } catch (e: any) {
                        message.error(e?.message || '处理失败')
                      }
                    }
                  }
                ]
              })
            }
          }
        ]
      }
    })

    return () => <Table />
  }
})
