import { type Ref, type VNode } from 'vue'
import { Tooltip, UiAntIcon, message ,Button} from '@pkg/ui'
import type { SearchTableConfig } from '@pkg/core/src/components/search-table'
import FileIcon from '@/components/FileIcon/index.vue'
import {
  FILE_CATEGORY_OPTIONS,
  FILE_EXTENSION_OPTIONS,
  TABLE_COLUMN_WIDTHS,
  TABLE_SCROLL_X,
  formatFileSize,
  formatDate
} from '../constants'
import type { FileItem } from '../types'

interface UseFileSearchTableConfigOptions {
  toolbar: VNode
  selectedDirectories: Ref<string[]>
  excludedDirectories: Ref<string[]>
  selectedRowKeys: Ref<number[]>
  handleMultipleSelect: (payload: any) => void
  previewFile: (file: FileItem) => void
  openFile: (file: FileItem) => void
  openInExplorer: (file: FileItem) => void
  openDeleteConfirmModal: (file: FileItem) => void
}

export function useFileSearchTableConfig(options: UseFileSearchTableConfigOptions) {
  const baseFileTableConfig: SearchTableConfig = {
    title: '文件搜索',
    toolbar: options.toolbar,
    requestURL: '/api/files/search',
    filter: {
      list: [
        { key: 'fileName', label: '文件名', type: 'input', fixed: true, config: { placeholder: '输入文件名关键词' } },
        { key: 'directoryKeyword', label: '文件目录', type: 'input', fixed: true, config: { placeholder: '目录包含该关键词' } },
        { key: 'category', label: '文件类型', type: 'select', autoSearchOnChange: true, fixed: true, config: { options: FILE_CATEGORY_OPTIONS } },
        {
          key: 'extensions',
          label: '文件后缀',
          type: 'select',
          autoSearchOnChange: true,
          fixed: true,
          config: { mode: 'tags', placeholder: '可多选或自定义输入，如 jpg、png、apk', options: FILE_EXTENSION_OPTIONS }
        },
        { key: 'sizeCondition', label: '大小条件', type: 'size-condition', fixed: true, withWrap: false, flex: 6 }
      ],
      default: { category: 'all', sizeCondition: { operator: 'gte' } },
      format: (params: any) => {
        const isPathInside = (parent: string, child: string): boolean => {
          const normalize = (value: string) => String(value || '').trim().replace(/\//g, '\\').toLowerCase()
          const parentPath = normalize(parent).replace(/\\+$/, '')
          const childPath = normalize(child).replace(/\\+$/, '')
          if (!parentPath || !childPath) return false
          return childPath === parentPath || childPath.startsWith(`${parentPath}\\`)
        }

        const result: Record<string, any> = {}
        result.query = String(params.fileName || '').trim()
        result.directoryKeyword = String(params.directoryKeyword || '').trim()
        result.page = params.current
        result.pageSize = params.size
        if (!result.directoryKeyword) delete result.directoryKeyword

        if (params.category === 'all') {
          // 不传 fileType
        } else if (params.category) {
          result.fileType = params.category
        }

        if (Array.isArray(params.extensions)) {
          const extensionList = params.extensions.map((item: unknown) => String(item || '').trim().toLowerCase().replace(/^\./, '')).filter(Boolean)
          if (extensionList.length > 0) {
            result.extensions = Array.from(new Set(extensionList))
          }
        }

        const sizeOperator = String(params.sizeCondition?.operator || 'gte')
        const sizeValue = Number(params.sizeCondition?.value)
        if (Number.isFinite(sizeValue) && sizeValue > 0) {
          if (sizeOperator === 'lte') {
            result.maxSize = sizeValue
          } else if (sizeOperator === 'eq') {
            result.sizeEq = sizeValue
          } else {
            result.minSize = sizeValue
          }
        }

        if (options.selectedDirectories.value.length > 0) {
          result.directoryPaths = options.selectedDirectories.value.join('||')
        }

        if (options.excludedDirectories.value.length > 0) {
          let nextExcluded = [...options.excludedDirectories.value]
          const removedExcluded: string[] = []
          const includePaths = options.selectedDirectories.value
          if (includePaths.length > 0) {
            nextExcluded = nextExcluded.filter((excludePath) => {
              const conflict = includePaths.some((includePath: string) => isPathInside(excludePath, includePath))
              if (conflict) removedExcluded.push(excludePath)
              return !conflict
            })
          }

          if (removedExcluded.length > 0) {
            message.info(`已自动忽略冲突排除目录：${removedExcluded.join('、')}`)
          }

          if (nextExcluded.length > 0) {
            result.excludeDirectoryPaths = nextExcluded.join('||')
          }
        }

        return result
      }
    },
    table: {
      scroll: { x: TABLE_SCROLL_X },
      columns: [
        {
          dataIndex: 'name',
          title: '文件名',
          customRender: ({ record }: { record: FileItem }) => (
            <div class="d-flex align-center file-name-cell">
              <FileIcon extension={record.extension} size={20} class="mr-2"/>
              <div class="file-name" onClick={() => options.previewFile(record)}>{record.name}</div>
            </div>
          ),
          width: TABLE_COLUMN_WIDTHS.name
        },
        {
          dataIndex: 'path',
          title: '文件路径',
          width: TABLE_COLUMN_WIDTHS.path,
          customRender: ({ record }: { record: FileItem }) => (
            <Tooltip title={record.path || '-'}>
              <div class="file-path-cell">{record.path || '-'}</div>
            </Tooltip>
          )
        },
        { dataIndex: 'size', title: '大小', width: TABLE_COLUMN_WIDTHS.size, sortable: true, customRender: ({ record }: { record: FileItem }) => formatFileSize(record.size) },
        { dataIndex: 'modified_time', title: '修改时间', width: TABLE_COLUMN_WIDTHS.modifiedTime, sortable: true, customRender: ({ record }: { record: FileItem }) => formatDate(record.modified_time) },
        {
          dataIndex: 'actions',
          title: '操作',
          width: TABLE_COLUMN_WIDTHS.actions,
          fixed: 'right',
          customRender: ({ record }: { record: FileItem }) => (
            <div class="d-flex align-center">
              <Tooltip title="打开">
                {() => (
                  <Button class="fm-grid-item__action-btn" onClick={() => options.openFile(record)}>
                    <UiAntIcon name="FolderOpenOutlined"/>
                  </Button>
                )}
              </Tooltip>
              <Tooltip title="打开目录">
                {() => (
                  <Button class="fm-grid-item__action-btn" onClick={() => options.openInExplorer(record)}>
                    <UiAntIcon name="FolderOutlined"/>
                  </Button>
                )}
              </Tooltip>
              <Tooltip title="删除">
                {() => (
                  <Button class="fm-grid-item__action-btn fm-grid-item__action-btn--danger" onClick={() => options.openDeleteConfirmModal(record)}>
                    <UiAntIcon name="DeleteOutlined"/>
                  </Button>
                )}
              </Tooltip>
            </div>
          )
        }
      ]
    }
  }

  const normalTableConfig: SearchTableConfig = {
    ...baseFileTableConfig,
    key: 'file-search-table-normal'
  }

  const multipleTableConfig: SearchTableConfig = {
    ...baseFileTableConfig,
    key: 'file-search-table-multiple',
    multiple: options.handleMultipleSelect,
    multipleValue: options.selectedRowKeys
  }

  return { baseFileTableConfig, normalTableConfig, multipleTableConfig }
}
