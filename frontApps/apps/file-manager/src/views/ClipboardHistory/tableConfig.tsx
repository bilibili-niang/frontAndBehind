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

  return useSearchTable({
    title: '剪贴板历史',
    columns,
    table: { columns } as any,
    customRequest: async () => {
      // 剪贴板数据从 store 取（不依赖后端），复用 useSearchTable 的请求协议
      // 注：项目规范要求列表接口走 requestURL（字符串 URL），本表数据在前端 store 中，
      //     暂用 customRequest 同步封装；后续可加 slice 接口改为 requestURL
      return {
        code: 200,
        success: true,
        msg: '',
        data: {
          records: options.data(),
          total: options.data().length,
          current: 1,
          size: options.data().length
        }
      }
    },
    toolbar: () => (
      <div class="clipboard-toolbar">
        <Button
          onClick={() => {
            // 刷新数据
          }}
        >
          刷新
        </Button>
      </div>
    )
  })
}