import { useSearchTable, useTableAction } from '@pkg/core/src/components/search-table'
import type { SearchTableConfig } from '@pkg/core/src/components/search-table'
import type { ClipboardItem } from '@/stores/clipboard'
import { h } from 'vue'
import { Button } from '@pkg/ui'
import { Image } from 'ant-design-vue'
import { FileTextOutlined, AppstoreOutlined, ClockCircleOutlined } from '@ant-design/icons-vue'
// import { CopyOutlined, DeleteOutlined } from '@ant-design/icons-vue' // 预留：useTableAction 支持图标名称字符串时使用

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
          return <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{record.content}</span>
        }
        if (record.type === 'image') {
          return (
            <Image
              src={record.content}
              style={{ maxHeight: '60px', maxWidth: '120px', objectFit: 'contain', borderRadius: '4px' }}
              preview={false}
            />
          )
        }
        if (record.type === 'files') {
          return (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                <FileTextOutlined style={{ color: '#1890ff' }} />
                <span style={{ fontSize: '14px' }}>{getFileCount(record.content)} 个文件</span>
              </div>
              <div class="file-list" style={{ fontSize: '12px', color: 'rgba(0,0,0,0.45)' }}>{getFileNames(record.content)}</div>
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <AppstoreOutlined style={{ fontSize: '12px' }} />
          <span style={{ fontSize: '12px' }}>{record.sourceApp}</span>
        </div>
      )
    },
    {
      key: 'time',
      title: '时间',
      customRender: ({ record }: { record: ClipboardItem }) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <ClockCircleOutlined style={{ fontSize: '12px' }} />
          <span style={{ fontSize: '12px' }}>{formatTime(record.timestamp)}</span>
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
            // color: 'primary', // 预留：TableAction 暂不支持 color 属性
            onClick: () => options.onCopy(record)
          },
          {
            title: '删除',
            icon: 'delete',
            // color: 'error', // 预留：TableAction 暂不支持 color 属性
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
      return {
        code: 200,
        data: {
          records: options.data(),
          total: options.data().length
        }
      }
    },
    toolbar: h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
      [
        h(
          Button,
          {
            onClick: () => {
              // 刷新数据
            }
          },
          '刷新'
        )
      ]
    )
  })
}
