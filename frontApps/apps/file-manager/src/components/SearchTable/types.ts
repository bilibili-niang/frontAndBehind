import type { VNode } from 'vue'

export interface TableColumn {
  key?: string
  dataIndex?: string
  title: string
  width?: number | string
  customRender?: (params: { record: any; index: number }) => VNode | string | null
  /** 是否允许排序，默认 false */
  sortable?: boolean | 'asc' | 'desc'
}

export interface FilterConfig {
  key: string
  label: string
  type: 'input' | 'select' | 'date' | 'number'
  fixed?: boolean
  config?: {
    placeholder?: string
    options?: { title: string; value: any }[]
    [key: string]: any
  }
}

export interface FilterState {
  list: FilterConfig[]
  default?: Record<string, any>
  format?: (params: Record<string, any>) => Record<string, any>
}

export interface ToolbarItem {
  icon?: string
  label: string
  onClick: () => void
  color?: string
  variant?: 'text' | 'outlined' | 'elevated'
}

export interface PaginationConfig {
  size?: number
  sizes?: number[]
  showSizeChanger?: boolean
  showTotal?: boolean
}

export interface TableConfig {
  scroll?: { x?: number | string; y?: number | string }
  columns?: TableColumn[]
  [key: string]: any
}

export interface SearchTableConfig {
  key?: string
  title?: string
  requestURL?: string
  columns: TableColumn[]
  filter?: FilterState
  toolbar?: ToolbarItem[]
  pagination?: PaginationConfig
  table?: TableConfig
  customRequest?: (params: any) => Promise<{ code: number; data: { records: any[]; total: number; size: number; current: number } }>
  onRowClick?: (record: any) => void
  onRowContextmenu?: (record: any, event: MouseEvent) => void
}

export interface SearchTableState {
  loading: boolean
  data: any[]
  total: number
  current: number
  size: number
  selectedRows: any[]
  filters: Record<string, any>
  /** 当前排序字段 */
  sortBy?: string
  /** 当前排序方向：'asc' | 'desc' */
  sortOrder?: 'asc' | 'desc'
}

export interface UseTableActionOptions {
  list: {
    title: string
    icon?: string
    onClick: () => void
    color?: string
  }[]
}
