import { ref } from 'vue'
import { Button, Tag } from '@pkg/ui'
import useModal from '@pkg/core/src/hooks/useModal'
import { useSearchTable, useTableAction } from '@pkg/core/src/components/search-table'
import { DeleteOutlined, UpOutlined, DownOutlined } from '@ant-design/icons-vue'
import { devErrorLogApi } from '@/api'
import './index.scss'

interface ErrorLog {
  id: number
  url: string
  method: string
  request_params: string | null
  request_body: string | null
  response_status: number
  response_body: string | null
  error_message: string | null
  created_at: string
}

function formatTime(timeStr: string): string {
  if (!timeStr) return ''
  const d = new Date(timeStr)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function truncateUrl(url: string, maxLen: number): string {
  if (!url) return ''
  if (url.length <= maxLen) return url
  return url.substring(0, maxLen) + '...'
}

function formatJson(str: string): string {
  if (!str) return ''
  try {
    return JSON.stringify(JSON.parse(str), null, 2)
  } catch {
    return str
  }
}

function getStatusColor(status: number): string {
  if (status >= 500) return 'red'
  if (status >= 400) return 'orange'
  return 'green'
}

export function openDevErrorLogDialog(): void {
  const expandedId = ref<number | null>(null)
  let modal: { close?: () => void } | null = null

  function toggleExpand(id: number) {
    expandedId.value = expandedId.value === id ? null : id
  }

  const { Table, refresh } = useSearchTable({
    toolbar: (
      <div class="dev-error-log-toolbar-actions">
        <Button
          size="small"
          danger
          onClick={async () => {
            const res = await devErrorLogApi.clearLogs()
            if (!res?.success || res.code !== 200) {
              return
            }
            expandedId.value = null
            await refresh()
          }}
        >
          <DeleteOutlined/> 清空
        </Button>
        <Button size="small" onClick={() => modal?.close?.()}>关闭</Button>
      </div>
    ),
    customRequest: devErrorLogApi.getLogs,
    table: {
      columns: [
        {
          title: '状态',
          dataIndex: 'response_status',
          key: 'status',
          width: 80,
          customRender: ({ record }: any) => <Tag
            color={getStatusColor(record.response_status)}>{record.response_status}</Tag>
        },
        {
          title: '方法',
          dataIndex: 'method',
          key: 'method',
          width: 140,
          customRender: ({ record }: any) => <span class="method">{record.method}</span>
        },
        {
          title: 'URL',
          dataIndex: 'url',
          key: 'url',
          customRender: ({ record }: any) => <span class="log-url"
                                                   onClick={() => toggleExpand(record.id)}>{truncateUrl(record.url, 60)}</span>
        },
        {
          title: '时间',
          dataIndex: 'created_at',
          key: 'time',
          width: 170,
          customRender: ({ record }: any) => <span class="text-gray">{formatTime(record.created_at)}</span>
        },
        {
          title: '',
          key: 'action',
          width: 60,
          customRender: ({ record }: any) => useTableAction({
            list: [
              {
                title: '',
                icon: expandedId.value === record.id ? <UpOutlined/> : <DownOutlined/>,
                onClick: () => toggleExpand(record.id)
              }
            ]
          })
        }
      ]
    }
  } as any)

  modal = useModal({
    // fullScreen: true,
    title: '开发环境错误日志',
    content: (
      <div class="dev-error-log-dialog">
        <Table/>
      </div>
    ),
    footer: null
  })
}
