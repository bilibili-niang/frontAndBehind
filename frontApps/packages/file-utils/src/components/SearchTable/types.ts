import type { VNode } from 'vue'

/**
 * 查询匹配规则字典
 */
export enum QueryDic {
  EQUAL = 'equal',
  NOT_EQUAL = 'notequal',
  LIKE = 'like',
  LIKE_LEFT = 'likeleft',
  LIKE_RIGHT = 'likeright',
  NOT_LIKE = 'notlike',
  GE = 'ge',
  GT = 'gt',
  LE = 'le',
  LT = 'lt',
  DATE_GE = 'datege',
  DATE_GT = 'dategt',
  DATE_LE = 'datele',
  DATE_LT = 'datelt',
  IS_NULL = 'null',
  NOT_NULL = 'notnull',
  IGNORE = 'ignore'
}

/**
 * 筛选控件类型
 * 
 * 当前已实现:
 * - input: 文本输入框
 * - select: 下拉选择
 * 
 * 待实现 (可根据需求扩展):
 * - input-number: 数字输入
 * - range-number: 数字范围
 * - date-picker: 日期选择
 * - range-picker: 日期范围
 * - time-picker: 时间选择
 * - time-range-picker: 时间范围
 * - cascader: 级联选择
 */
export type FilterWidgetType =
  | 'input'       // ✅ 已实现
  | 'select'      // ✅ 已实现
  // 以下为预留类型，可根据需求逐步实现:
  | 'input-number'    // 数字输入
  | 'range-number'    // 数字范围
  | 'date-picker'     // 日期选择
  | 'range-picker'    // 日期范围
  | 'time-picker'     // 时间选择
  | 'time-range-picker' // 时间范围
  | 'cascader'        // 级联选择

/**
 * 筛选项配置
 */
export interface FilterItem {
  key: string
  label: string
  type?: FilterWidgetType
  widget?: (props: any) => VNode
  config?: Record<string, any>
  flex?: number
  fixed?: boolean
  hidden?: boolean
  withWrap?: boolean
  maxWidth?: number
  minWidth?: number
}

/**
 * 筛选定义
 */
export interface FilterDefine {
  list: FilterItem[]
  format?: (rawParams: Record<string, any>) => Record<string, any>
  default?: Record<string, any>
}

/**
 * 表格列配置
 */
export interface TableColumn {
  key?: string
  dataIndex?: string
  title?: string
  width?: number | string
  fixed?: 'left' | 'right' | boolean
  hidden?: boolean
  sorter?: boolean
  sortDirections?: ('ascend' | 'descend')[]
  defaultSortOrder?: 'ascend' | 'descend'
  customRender?: (props: { record: any; index: number; renderIndex: number; column: TableColumn }) => VNode | string | any
  [key: string]: any
}

/**
 * 表格配置
 */
export interface TableConfig {
  columns?: TableColumn[]
  dataSource?: any[]
  loading?: boolean
  scroll?: { x?: number | string; y?: number | string }
  [key: string]: any
}

/**
 * 请求参数
 */
export interface RequestParams {
  current: number
  size: number
  ascs?: string
  descs?: string
  [key: string]: any
}

/**
 * 响应数据
 */
export interface ResponsePaginationData<T = any> {
  code?: number
  message?: string
  data: {
    records: T[]
    total: number
    size: number
    current: number
  } | T[]
}

/**
 * SearchTable 配置
 */
export interface SearchTableConfig {
  /** 表格唯一标识 */
  key?: string
  className?: string
  /** 表格标题 */
  title?: any
  titleBehind?: any
  /** 工具栏 */
  toolbar?: any
  toolbarHidden?: boolean
  filterFront?: any
  filterBehind?: any
  /** 筛选器定义 */
  filter?: FilterDefine
  dataSourceFormat?: (dataSource: any[]) => any[]
  /** 表格列配置 */
  columns?: TableColumn[]
  /** 表格配置 */
  table?: TableConfig
  customTable?: (dataSource: any[], options: { loading: boolean }) => any
  /** 请求地址 */
  requestURL?: string
  /** 导出地址 */
  exportURL?: string
  /** 默认降序字段 */
  defaultDescs?: string
  /** 自定义请求 */
  customRequest?: (params: RequestParams) => Promise<unknown>
  /** 拦截请求 */
  onInterceptRequest?: (params: RequestParams) => RequestParams
  /** 拦截响应 */
  onInterceptResponse?: <T>(response: ResponsePaginationData<T>) => ResponsePaginationData<T>
  /** 重置时触发 */
  onReset?: () => void
  props?: Record<string, any>
  footer?: () => any
  onActivated?: () => void
  initialSize?: number
  /** 是否开启多选 */
  multiple?: () => any
  /** 多选值 */
  multipleValue?: any
  /** 数据源 */
  dataSource?: any[]
  /** 分页配置 */
  pagination?: any
  /** 行点击事件 */
  onRowClick?: (record: any) => void
  /** 行右键事件 */
  onRowContextmenu?: (record: any, event: MouseEvent) => void
}

/**
 * 表格操作项
 */
export interface TableAction {
  title: string
  description?: any
  type?: 'default' | 'danger'
  disabled?: boolean
  hidden?: boolean
  permission?: string | string[]
  icon?: any
  color?: string
  onClick?: (record?: any) => void
  perm?: string
  label?: string
  pagePath?: string
  hiddenMode?: 'hide' | 'disable'
}
