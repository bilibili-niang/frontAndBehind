import { useSearchTable, useTableAction } from '@pkg/core'
import type { SearchTableConfig } from '@pkg/core'
import type { ClipboardItem } from '@/stores/clipboard'
import { Button, Image } from '@pkg/ui'
import { FileTextOutlined, AppstoreOutlined, ClockCircleOutlined } from '@ant-design/icons-vue'

function getFileCount(content: string): number {
  return content.split('\n').filter(f => f.trim()).length
}

function getFileNames(content: string): string {
  const files = content.split('\n').filter(f => f.trim())
  if (files.length <= 2) {
    return files.map(f => f.split('/').pop()).join(', ')
  }
  return files.slice(0, 2).map(f => f.split('/').pop()).join(', ') + '...'
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHour = Math.floor(diffMs / 3600000)
  const diffDay = Math.floor(diffMs / 86400000)

  if (diffMin < 1) return '刚刚'
  if (diffMin < 60) return `${diffMin}分钟前`
  if (diffHour < 24) return `${diffHour}小时前`
  if (diffDay < 7) return `${diffDay}天前`

  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function createClipboardTable(options: {
  data: () => ClipboardItem[]
  onRowClick: (item: ClipboardItem) => void
  onCopy: (item: ClipboardItem) => void
  onRemove: (id: string) => void
}) {
  const columns = [
    {
      key: 'content',
      title: '内容',
      customRender: ({ record }: { record: ClipboardItem }) => {
        if (record.type === 'text') {
          return <span class="clipboard-cell clipboard-cell--text">{record.content}</span>
        }
        if (record.type === 'image') {
          return (
            <Image
              src={record.content}
              class="clipboard-cell clipboard-cell--image"
              preview={false}
            />
          )
        }
        if (record.type === 'files') {
          return (
            <div class="clipboard-cell clipboard-cell--files">
              <div class="clipboard-files-header">
                <FileTextOutlined class="clipboard-files-header__icon" />
                <span>{getFileCount(record.content)} 个文件</span>
              </div>
              <div class="file-list">{getFileNames(record.content)}</div>
            </div>
          )
        }
        return ''
      }
    },
    {
      key: 'source',
      title: '来源',
      customRender: ({ record }: { record: ClipboardItem }) => (
        <div class="clipboard-meta">
          <AppstoreOutlined />
          <span>{record.sourceApp}</span>
        </div>
      )
    },
    {
      key: 'time',
      title: '时间',
      customRender: ({ record }: { record: ClipboardItem }) => (
        <div class="clipboard-meta">
          <ClockCircleOutlined />
          <span>{formatTime(record.timestamp)}</span>
        </div>
      )
    },
    {
      key: 'actions',
      title: '操作',
      width: '120px',
      customRender: ({ record }: { record: ClipboardItem }) => useTableAction({
        list: [
          {
            title: '复制',
            icon: 'copy',
            onClick: () => options.onCopy(record)
          },
          {
            title: '删除',
            icon: 'delete',
            onClick: () => options.onRemove(record.id)
          }
        ]
      })
    }
  ] as any

  const { Table, refresh } = useSearchTable({
    title: '剪贴板历史',
    table: { columns } as any,
    // 剪贴板数据从 store 取（不依赖后端），走本地数据源通道由组件前端分页
    dataSource: () => options.data(),
    toolbar: () => (
      <div class="clipboard-toolbar">
        <Button
          onClick={() => {
            void refresh()
          }}
        >
          刷新
        </Button>
      </div>
    )
  })

  return { Table, refresh }
}