import { defineComponent } from 'vue'
import { useSearchTable } from '../../../components/search-table'
import { Tag } from '@pkg/ui'
import { $getLoginLogList } from '../../../api/log'

const RESULT_OPTIONS = [
  { value: 1, label: '成功', color: 'success' },
  { value: 0, label: '失败', color: 'error' }
]

export default defineComponent({
  name: 'LoginLog',
  setup() {
    const { Table } = useSearchTable({
      title: '登录日志',
      requestURL: '/log/login',
      request: $getLoginLogList,
      filter: {
        list: [
          { key: 'userName', label: '用户名', type: 'input', fixed: true },
          { key: 'ip', label: 'IP 地址', type: 'input' },
          {
            key: 'result',
            label: '登录结果',
            type: 'select',
            config: { options: RESULT_OPTIONS }
          }
        ]
      },
      table: {
        columns: [
          { title: '用户名', dataIndex: 'userName', width: 140 },
          { title: 'IP 地址', dataIndex: 'ip', width: 140 },
          { title: '浏览器', dataIndex: 'browser', width: 120, hidden: true },
          { title: '操作系统', dataIndex: 'os', width: 120 },
          {
            title: '登录结果',
            dataIndex: 'result',
            width: 100,
            customRender: ({ text }) => {
              const item = RESULT_OPTIONS.find((i) => i.value === text)
              return <Tag color={item?.color}>{item?.label ?? '-'}</Tag>
            }
          },
          { title: '登录类型', dataIndex: 'type', width: 120, hidden: true },
          { title: '登录地点', dataIndex: 'location', width: 200 },
          { title: '失败原因', dataIndex: 'failReason', width: 200, ellipsis: true },
          {
            title: '登录时间',
            dataIndex: 'createdAt',
            width: 180,
            fixed: 'right',
            sorter: true
          }
        ]
      }
    })

    return () => <Table />
  }
})
