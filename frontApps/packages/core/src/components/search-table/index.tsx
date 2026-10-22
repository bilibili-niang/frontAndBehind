import './styles/style.scss'

import {
  computed,
  defineComponent,
  getCurrentInstance,
  h,
  type HTMLAttributes,
  onActivated,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  type PropType,
  reactive,
  type Ref,
  ref,
  type SlotsType,
  watch,
  withModifiers
} from 'vue'

import type {TableProps} from '@pkg/ui'
import {
  Checkbox,
  Icon,
  message,
  Modal,
  Pagination,
  Popover,
  TableSummary,
  Tooltip
} from '@pkg/ui'
import Filter, {type FilterDefine} from './filter'
import Table, {type ITableSort} from './table'
import request, {
  type ResponsePaginationData
} from '../../api/request'
import {PREFIX_CLS} from '@pkg/config'
import emitter from '../../utils/emitter'
import {snakeCase} from 'lodash-es'
import {
  getSimpleText,
  withImageResize
} from '../../utils'
import uuid from '../../utils/uuid'
import {
  useRequestErrorMessage
} from '../../hooks/useRequestErrorMessage'
import useMapView from '../../hooks/useMapView'
import useBasicLayoutStore
  from '../../stores/basic-layout'
import {
  type ComputedValue,
  useComputedValue
} from '../../hooks/useComputedValue'
import useModal from '../../hooks/useModal'
import {useRoute} from 'vue-router'
import {renderAnyNode} from '@pkg/utils'
import {getColumnWidth, loadHiddenColumns, saveHiddenColumns, columnKeyOf} from './utils'
import usePermissionStore
  from '../../stores/permission'

// 自定义 loading 指示器：环形旋转动画
const LoadingIndicator = () =>
  h('div', { class: 'st-loading-spinner' }, [
    h('svg', { viewBox: '0 0 50 50', class: 'st-loading-svg' }, [
      h('circle', {
        cx: '25',
        cy: '25',
        r: '20',
        fill: 'none',
        'stroke-width': '3'
      })
    ])
  ])

export type OmittedTableProps =
  Omit<TableProps<any>, 'columns'>
  &
  HTMLAttributes
  & {
  columns?: (Exclude<TableProps<any>['columns'], undefined>[number] & {
    hidden?: boolean
  })[]
} // 拓展
  // hidden
  // 属性，支持隐藏

export interface SearchTableConfig {
  /** 表格的key，全局唯一 */
  key?: string
  className?: string
  /** 表格标题 */
  title?: any
  titleBehind?: any
  /** 工具栏 */
  toolbar?: any
  /** 隐藏工具栏：适用于选择器控件场景 */
  toolbarHidden?: boolean
  filterFront?: any
  filterBehind?: any
  /** 过滤器定义 */
  filter?: ComputedValue<FilterDefine>
  dataSourceFormat?: (dataSource: any[]) => any[]
  /** 表格配置参数，继承自 Antd Table 组件 */
  table?: OmittedTableProps | ComputedValue<OmittedTableProps>
  customTable?: (dataSource: any[], options: {
    loading: boolean
  }) => any
  /** 请求地址 */
  requestURL?: string
  /** 导出地址 */
  exportURL?: string
  /**
   * 右上角内置按钮（导出 / 全屏 / 设置）。
   * 之前 SearchTable 会固定渲染这三个按钮；现在默认全部关闭，避免在所有 useSearchTable 场景里“强制出现”。
   * 如需开启，请显式传入：
   * builtInActions: { export: true, fullScreen: true, settings: true }
   */
  builtInActions?: {
    export?: boolean
    fullScreen?: boolean
    settings?: boolean
  }
  // 默认降序字段，默认 create_time
  defaultDescs?: string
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
  pageSizeOptions?: (string | number)[]
  /* 是否开启多选,如果传入了function,那么在选择时会触发该方法 */
  multiple?: () => any
  /* 多选时 */
  multipleValue?: any
  /**
   * 动态展示列：开启后表头「共 N 条」前出现「展示列」下拉多选，勾选持久化 localStorage。
   * 存储键取 config.key（需全局唯一，形如 st-columns:<key>）；未开启或未传 key 时不渲染入口。
   * fixed 列（如操作列）不可隐藏。
   */
  columnSettings?: boolean
}

type RequestParams = {
  /** 当前页码，默认 1 */
  current: number
  /** 分页尺寸 */
  size: number
  /** 排序字段key */
  ascs?: string
  /** 排序规则 asc升序，desc降序 */
  descs?: string
  /** 过滤字段key: 过滤值 */
  [filterKey: string]: any
}

const SearchTable = defineComponent({
  name: 'SearchTable',
  props: {
    tableKey: {type: String},
    columnSettings: {type: Boolean},
    dataRef: {},
    toolbar: {},
    toolbarHidden: {
      type: Boolean
    },
    title: {},
    titleBehind: {},
    filter: {
      type: Object as PropType<ComputedValue<FilterDefine>>
    },
    filterFront: {},
    filterBehind: {},
    requestURL: {
      type: String
    },
    exportURL: {
      type: String
    },
    builtInActions: {
      type: Object as PropType<Required<NonNullable<SearchTableConfig['builtInActions']>>>,
      default: () => ({
        export: false,
        fullScreen: false,
        settings: false
      })
    },
    defaultDescs: {
      type: String
    },
    table: {
      type: Object as PropType<ComputedValue<OmittedTableProps>>,
      default: () => computed({} as any)
    },
    customTable: {},
    dataSourceFormat: {
      type: Function
    },
    footer: {
      type: Function
    },
    rowSelection: {
      type: Object,
      default: () => ({})
    },
    filterCompRef: {
      type: Object as PropType<Ref>
    },
    onInterceptRequest: {
      type: Function as PropType<(params: RequestParams) => RequestParams>
    },
    onInterceptResponse: {
      type: Function as PropType<<T>(response: ResponsePaginationData<T>) => ResponsePaginationData<T>>
    },
    initialSize: {
      type: Number,
      default: 20
    },
    pageSizeOptions: {
      type: Array as PropType<Array<string | number>>,
      default: () => []
    },
    /*
     * 如果开启,会在最后一列添加多选框
     * */
    multiple: {
      type: Function
    },
    // 多选选中的值,是个响应式的
    multipleValue: {
      type: Object,
      default: () => ({value: []})
    }
  },
  slots: Object as SlotsType<{
    default: any
    title: any
    titleBehind: any
    toolbar: any
    filterFront: any
    filterBehind: any
  }>,
  emits: {
    reset: () => true
  },
  setup(props, {emit, attrs, slots}) {
    const isLoading = ref(false)
    const dataSourceRef = ref([])
    
    // 如果开启了多选,则引入指定的样式文件
    if (props?.multiple) {
      // 调试输出移除：避免开启多选时刷屏控制台
      import('../../components/search-table/styles/expansionStyle.scss')
    }
    
    const dataSource = computed(() => {
      try {
        return props.dataSourceFormat?.(dataSourceRef.value) ?? dataSourceRef.value
      } catch {
        return dataSourceRef.value
      }
    })
    const filterRef = useComputedValue(props.filter || {list: []})
    const filterComp = props.filterCompRef ?? ref()
    
    const pagination = reactive({
      size: props.initialSize ?? 20,
      current: 1,
      total: 0
    })
    const mergedPageSizeOptions = computed(() => {
      const defaults = [10, 20, 50, 100]
      const extras = (props.pageSizeOptions || [])
        .map((item) => Number(item))
        .filter((item) => Number.isFinite(item) && item > 0)
      return Array.from(new Set([...defaults, ...extras]))
        .sort((a, b) => a - b)
        .map((item) => String(item))
    })
    const tableRef = ref()
    const successRef = ref(false)
    const errorRef = ref(false)
    const sorterRef = ref<{
      descs?: string
      ascs?: string
    }>({
      descs: props.defaultDescs ?? 'create_time',
      ascs: undefined
    })
    
    let requestParamsTemp: any = {}
    let lastParams: any = {}
    const fetchData = (params = lastParams) => {
      lastParams = params
      if (!props.requestURL) {
        message.warning('请设置 requestURL')
        return Promise.reject()
      }
      if (!silent.value) {
        isLoading.value = true
      }
      try {
        const onResolveHandler = (res: any) => {
          props.onInterceptResponse?.(res.data)
          
          try {
            if (props.onInterceptResponse) {
              res.data = props.onInterceptResponse(res.data)
            }
          } catch {
            // ignore
          }
          
          successRef.value = true
          errorRef.value = false
          if (res.message) {
            message.success(res.message)
          }
          isLoading.value = false
          
          if (Array.isArray(res.data)) {
            dataSourceRef.value = res.data
          } else {
            try {
              dataSourceRef.value = res.data.records
              pagination.total = res.data.total
              pagination.size = res.data.size
              pagination.current = res.data.current
            } catch (err) {
              dataSourceRef.value = []
              pagination.total = 0
            }
          }
          try {
            const dataRef: any = props.dataRef
            dataRef.value = dataSourceRef.value
          } catch (err) {
            err
          }
          
          // 数据更新后表格自动滚动到顶部
          try {
            if (tableRef.value?.$el && !silent.value) {
              const tableBody = tableRef.value.$el.querySelector(`.${PREFIX_CLS}-table-body`)
              if (tableBody) {
                tableBody.scrollTop = 0
              }
            }
          } catch {
            // ignore
          }
        }
        const onErrorHandler = (err: any) => {
          errorRef.value = true
          successRef.value = false
          dataSourceRef.value = []
          useRequestErrorMessage(err)
          isLoading.value = false
        }
        
        let requestParams = {
          current: pagination.current,
          size: pagination.size,
          // ascs: undefined,
          // descs: undefined,
          ...sorterRef.value,
          ...params
        }
        
        if (props.onInterceptRequest) {
          try {
            requestParams = props.onInterceptRequest(requestParams)
          } catch {
            // ignore
          }
        }
        
        requestParamsTemp = requestParams
        
        return request<{ message: string }, {
            message: string
          }>({
            url: props.requestURL,
            method: 'get',
            params: requestParams
          })
            .then(onResolveHandler)
            .catch(onErrorHandler)
      } catch (err) {
        isLoading.value = false
      }
    }
    
    const onSearch = (payload: Record<string, any>) => {
      pagination.current = 1
      fetchData({...payload})
    }
    
    emitter.off(`SearchTableRefresh:${props.tableKey}`)
    emitter.off(`SearchTableSilentRefresh:${props.tableKey}`)
    emitter.on(`SearchTableRefresh:${props.tableKey}`, () => {
      fetchData()
    })
    
    const silent = ref(false)
    emitter.on(`SearchTableSilentRefresh:${props.tableKey}`, async () => {
      silent.value = true
      await fetchData()
      silent.value = false
    })
    
    emitter.off(`SearchTableReload:${props.tableKey}`)
    emitter.on(`SearchTableReload:${props.tableKey}`, () => {
      pagination.current = 1
      fetchData()
    })
    
    onBeforeUnmount(() => {
      emitter.off(`SearchTableRefresh:${props.tableKey}`)
      emitter.off(`SearchTableSilentRefresh:${props.tableKey}`)
      emitter.off(`SearchTableReload:${props.tableKey}`)
    })
    
    const onPaginationChange = (page: number, size: number) => {
      pagination.current = page
      pagination.size = size
      fetchData(filterComp.value.getFilterState())
    }
    
    // 改为由 Filter 触发，有需要再调整
    // onMounted(fetchData)
    
    // 列头过滤态 → 顶部筛选条 state 的写透格式：
    // null（antd 表示已清除）→ undefined（覆盖清除）；单值数组 → 标量（筛选条 Select 可回显）
    const columnFiltersPatch = (filters?: Record<string, any[] | null>) => {
      const patch: Record<string, any> = {}
      Object.entries(filters ?? {}).forEach(([key, value]) => {
        if (value === null) {
          patch[key] = undefined
        } else if (Array.isArray(value)) {
          patch[key] = value.length === 1 ? value[0] : value
        } else {
          patch[key] = value
        }
      })
      return patch
    }

    const handleSort = (sorter: ITableSort) => {
      sorterRef.value = {
        descs: undefined,
        ascs: undefined
      }
      if (sorter.order) {
        sorterRef.value[sorter.order === 'desc' ? 'descs' : 'ascs'] = snakeCase(sorter.key)
      }
      // 列头筛选写透进顶部筛选条（单一数据源；未在筛选条声明的 key 也会被
      // getFilterState 原样带出），顶部修改/重置后列头图标经受控 filteredValue 同步
      filterComp.value?.patchFilterState?.(columnFiltersPatch(sorter.filters))
      // 排序/过滤后结果集变化，回第一页避免停在原页码看到空列表
      pagination.current = 1
      fetchData(filterComp.value?.getFilterState())
    }
    
    const handleExport = () => {
      const msgId = uuid()
      message.loading({
        key: msgId,
        content: '请求创建导出任务中...'
      })
      
      const {
        current,
        size,
        ...exportParams
      } = requestParamsTemp
      
      const exportURL = props.exportURL ? props.exportURL : props.requestURL?.replace(/(\?.*)?$/, '/export$1')
      
      request({
        url: exportURL,
        method: 'get',
        params: {...exportParams, ...filterComp.value.getFilterState()}
      })
        .then((res: any) => {
          if (res.code === 200) {
            message.success({
              key: msgId,
              content: res.msg || '已创建导出任务'
            })
            emitter.emit('refreshTaskCount')
          } else {
            message.error({
              key: msgId,
              content: '该表格不支持导出'
            })
          }
        })
        .catch((err) => {
          message.error({
            key: msgId,
            content: '该表格不支持导出'
          })
        })
    }
    const isFullScreen = ref(false)
    
    const isRouteComponent = () => {
      const instance = getCurrentInstance()
      // 检查组件实例是否有 $route 和 $router 属性
      return (
        instance &&
        instance.appContext.config.globalProperties.$route !== undefined &&
        instance.appContext.config.globalProperties.$router !== undefined
      )
    }
    
    // 仅作为页面组件时才使用菜单栏对应标题
    const flatenSideMenus = useBasicLayoutStore().flatenSideMenus
    const a = isRouteComponent() && flatenSideMenus
      ? flatenSideMenus.find((item) => item.path === useRoute()?.path)
      : undefined

    // ===== 动态展示列（columnSettings + tableKey 开启）：勾选持久化 localStorage =====
    const columnSettingsEnabled = computed(() => !!(props as any).columnSettings && !!props.tableKey)
    // 存隐藏键而非可见键：新增列默认可见、删除列保存时自清理
    const hiddenColumnKeys = ref<string[]>(
      columnSettingsEnabled.value ? loadHiddenColumns(props.tableKey as string) : []
    )
    /** 可配置的列清单（来自原始 columns；fixed 列如操作列不可隐藏） */
    const columnSettingsList = computed(() => {
      if (!columnSettingsEnabled.value) return []
      // @ts-ignore
      const cols = (props.table?.columns || props.table?.value?.columns || []) as any[]
      return cols
        .filter(col => col.dataIndex !== undefined || col.key !== undefined)
        .map(col => ({
          key: columnKeyOf(col),
          title: typeof col.title === 'string' && col.title ? col.title : columnKeyOf(col),
          fixed: !!col.fixed
        }))
    })
    const toggleColumnVisible = (key: string, visible: boolean) => {
      const next = new Set(hiddenColumnKeys.value)
      visible ? next.delete(key) : next.add(key)
      hiddenColumnKeys.value = [...next]
      saveHiddenColumns(props.tableKey as string, hiddenColumnKeys.value)
    }
    const resetColumnSettings = () => {
      hiddenColumnKeys.value = []
      saveHiddenColumns(props.tableKey as string, [])
    }

    // 计算表单列
    const computedColumns = computed(() => {
      // 列头过滤受控源：Filter 内部 state（expose 出来的 reactive 对象）。
      // 顶部筛选条修改/重置时这里重算，列头过滤图标同步清空
      const filterState: Record<string, any> | undefined = filterComp.value?.state
      // @ts-ignore
      let tempColumn = (props.table?.columns || props.table?.value?.columns || []).map((column) => {
        const merged: Record<string, any> = {
          ...column,
          customRender: column.customRender
            ? (...args: any[]) => {
              try {
                return column.customRender(...args)
              } catch (err) {
                // ignore
                return null
              }
            }
            : undefined
        }
        // 声明了 filters 的列走受控 filteredValue（值从筛选条 state 投影），
        // undefined/null/'' 统一映射 antd 的 null（无过滤态）
        if ((column as any).filters?.length) {
          const filterKey = (column as any).key ?? column.dataIndex
          const value = filterState?.[filterKey]
          merged.filteredValue =
            value === undefined || value === null || value === ''
              ? null
              : Array.isArray(value)
                ? value
                : [value]
        }
        return merged
      })

      // 动态展示列：过滤被隐藏的列（多选列在下方追加，不受影响）
      if (columnSettingsEnabled.value && hiddenColumnKeys.value.length) {
        const hidden = new Set(hiddenColumnKeys.value)
        tempColumn = tempColumn.filter(col => !hidden.has(columnKeyOf(col)))
      }

      // 表单多选功能
      if (props?.multiple) {
        tempColumn = [
          {
            dataIndex: 'selection',
            title: '',
            width: 48,
            align: 'center',
            customRender: (value: {
              record: { id: string };
              index: number;
              renderIndex: number;
              column: object
            }) => {
              return (
                <Checkbox
                  checked={props.multipleValue.value.includes(value.record.id)}
                  onChange={(e) => {
                    props!.multiple(value)
                  }}
                  class="st-multiple-checkbox"
                />
              )
            }
          },
          ...tempColumn
        ]
      }
      
      // 表单多选功能 end
      
      // 表单列宽度自适应 如果不想使用 getColumnWidth ,那直接返回 tempColumn 即可
      return getColumnWidth(tempColumn, dataSource.value)
    })
    
    // 当前页面是否开启多选且该页面所有的id是否在props.multipleValue.value中
    const isAllChecked = computed(() => {
      if (!props.multiple) {
        return false
      } else {
        return dataSource.value.length == props.multipleValue.value.length
      }
    })
    
    /*
     * 表单开启多选时footer应该是强制使用多选状态下的footer
     * */
    const footerComputed = computed(() => {
      if (props.multiple) {
        return (
          <div class="st-batch-bar">
            <div class="st-check-all">
              <Checkbox
                class="st-multiple-checkbox"
                onChange={(e) => {
                  // 提交本页所有数据
                  props!.multiple(dataSource.value)
                }}
                checked={isAllChecked.value}
                // indeterminate={indeterminate}
              />
              &ensp; 已选 {props.multipleValue.value.length}／{dataSource.value?.length} 项
            </div>
          </div>
        )
      } else {
        return props?.footer?.()
      }
    })
    
    const headerRef = ref<HTMLElement>()
    const tableStickyTop = ref(0)
    const onHeaderResize: ResizeObserverCallback = (e) => {
      const entry = e?.[0]
      if (!entry) return
      const target = entry.target as Element | null
      if (!target || !target.isConnected) return
      const marginBottom = Number.parseInt(getComputedStyle(target).marginBottom, 10) || 0
      tableStickyTop.value = entry.contentRect.height + marginBottom
    }
    const o = new ResizeObserver(onHeaderResize)
    
    const tableMaxWidth = ref(10000)
    const calcMaxWidth = () => {
      const rect = headerRef.value?.getBoundingClientRect()
      if (!rect) return
      tableMaxWidth.value = document.documentElement.offsetWidth - rect.left
    }
    const wo = new ResizeObserver(calcMaxWidth)
    
    onMounted(() => {
      calcMaxWidth()
      try {
        const target =
          document.querySelector('.ice-basic-layout__router-view-content') ||
          document.querySelector('.main-scroll .ui-scrollbar')
        if (target) {
          wo.observe(target)
        } else {
          // 找不到 router 内容容器并不是错误（比如弹窗/独立布局），避免刷屏控制台
          // 兜底：观察视口根元素尺寸变化，并监听窗口大小变化
          try {
            wo.observe(document.documentElement)
          } catch {
          }
          window.addEventListener('resize', calcMaxWidth)
        }
      } catch {
        // 静默失败：ResizeObserver 仅用于自适应宽度，失败不应影响页面
      }
    })
    
    watch(
      () => headerRef.value,
      () => {
        o.disconnect()
        if (headerRef.value) {
          o.observe(headerRef.value)
        }
      }
    )
    
    onUnmounted(() => {
      o.disconnect()
      wo.disconnect()
      window.removeEventListener('resize', calcMaxWidth)
    })
    
    return () => {
      const title =
        (slots.title?.(a?.meta?.title) ?? typeof props.title === 'function')
          ? (props.title as Function)(a?.meta?.title)
          : props.title
      return (
        <div
          class={['st-container', isFullScreen.value && 'fullscreen']}
          onContextmenu={() => {
            // console.log('表单计算出来的列')
            // console.log(computedColumns.value)
          }}
        >
          <div
            class="st-body"
            /* exception: 动态 CSS 变量与 props 驱动尺寸，无法用 class 表达 */
            style={{
              '--table-sticky-top': `${tableStickyTop.value}px`,
              maxWidth: `${tableMaxWidth.value}px`
            }}
          >
            <div class="st-header"
                 ref={headerRef}>
              {!props.toolbarHidden && (
                <div class="st-toolbar">
                  <h2 key="title">
                    {title && (a?.meta?.title || title)}&emsp;
                    {renderAnyNode(props.titleBehind) ?? slots.titleBehind?.()}
                  </h2>
                  
                  <div
                    class="st-toolbar-actions">{slots.toolbar?.() ?? props.toolbar}</div>
                  {(props.builtInActions.export || props.builtInActions.fullScreen || props.builtInActions.settings) && (
                    <div class="st-tools">
                      {props.builtInActions.export && (
                        <div
                          class={['st-tool-btn clickable', props.exportURL && 'custom-export']}
                          onClick={handleExport}
                        >
                          <Icon name="download"/>
                          <span>导出</span>
                        </div>
                      )}
                      {props.builtInActions.fullScreen && (
                        <div
                          class={['st-tool-btn clickable', isFullScreen.value && 'active']}
                          onClick={() => (isFullScreen.value = !isFullScreen.value)}
                        >
                          <Icon
                            name="full-screen"></Icon>
                          <span>{isFullScreen.value ? '退出全屏' : '全屏'}</span>
                        </div>
                      )}
                      {props.builtInActions.settings && (
                        <div
                          class="st-tool-btn disabled"
                          onClick={() => message.info('设置表格，暂未支持')}>
                          <Icon
                            name="settings"></Icon>
                          <span>设置</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {renderAnyNode(props.filterFront) ?? slots.filterFront?.()}
              {filterRef.value && (
                <Filter
                  ref={filterComp}
                  filter={filterRef.value}
                  onSearch={onSearch}
                  onReset={() => {
                    emit('reset')
                  }}
                  defaultState={filterRef.value?.default ?? {}}
                />
              )}
              {renderAnyNode(props.filterBehind) ?? slots.filterBehind?.()}
              <div class="st-footer">
                <div class="st-footer-left">
                  {columnSettingsEnabled.value && (
                    <Popover trigger={['click']} placement="bottomLeft" overlayClassName="st-column-settings-popover">
                      {{
                        default: () => (
                          <div class="st-column-settings-trigger" title="配置表格展示列">
                            <Icon name="settings" />
                            <span>展示列</span>
                          </div>
                        ),
                        content: () => (
                          <div class="st-column-settings-panel">
                            <div class="st-column-settings-panel__head">
                              <span>展示列</span>
                              <a onClick={resetColumnSettings}>重置</a>
                            </div>
                            <div class="st-column-settings-panel__list">
                              {columnSettingsList.value.map(col => {
                                const checked = !hiddenColumnKeys.value.includes(col.key)
                                const visibleCount = columnSettingsList.value.filter(c => !hiddenColumnKeys.value.includes(c.key)).length
                                return (
                                  <label
                                    key={col.key}
                                    class="st-column-settings-panel__item"
                                  >
                                    <Checkbox
                                      checked={checked}
                                      disabled={col.fixed || (!checked && visibleCount <= 1)}
                                      onChange={(e: any) => toggleColumnVisible(col.key, e.target.checked)}
                                    />
                                    <span>{col.title}</span>
                                  </label>
                                )
                              })}
                            </div>
                          </div>
                        )
                      }}
                    </Popover>
                  )}
                  {isLoading.value ? (
                    <strong
                      class="st-summary">加载中...</strong>
                  ) : successRef.value ? (
                    <strong class="st-summary">
                      <span>共 {pagination.total || dataSourceRef.value.length} 条</span>
                      {dataSource.value.length > 1 ? (
                        <span>
                          ，当前第 {(pagination.current - 1) * pagination.size + 1} ~{' '}
                          {(pagination.current - 1) * pagination.size + dataSource.value.length} 条
                        </span>
                      ) : (
                        pagination.total > 0 && `，当前第 ${(pagination.current - 1) * pagination.size + 1} 条`
                      )}
                    </strong>
                  ) : errorRef.value ? (
                    <div class="st-error">
                      <Icon
                        name="error-bold"></Icon>
                      <strong>加载失败，请稍后重试</strong>
                    </div>
                  ) : (
                    ''
                  )}
                </div>

                <Pagination
                  showLessItems
                  pageSize={pagination.size}
                  current={pagination.current}
                  total={pagination.total}
                  pageSizeOptions={mergedPageSizeOptions.value}
                  showQuickJumper
                  showSizeChanger
                  onChange={onPaginationChange}
                />
              </div>
            </div>
            {(props.customTable as any)?.(dataSource.value, {loading: isLoading.value}) ?? (
              <div class="st-table-area">
                <div class="st-table-inner">
                  <Table
                    ref={tableRef}
                    // @ts-ignore
                    rowKey={(record: any) => record.id}
                    rowSelection={props.rowSelection}
                    tableStickyTop={tableStickyTop.value}
                    defaultDescs={props.defaultDescs}
                    nativeProps={{
                      // @ts-ignore
                      ...props.table.value,
                      ...props.table,
                      columns: computedColumns.value,
                      dataSource: dataSource.value,
                      loading: {
                        spinning: isLoading.value,
                        indicator: h(LoadingIndicator)
                      }
                    }}
                    onSort={handleSort}
                  >
                    {{
                      ...slots,
                      title: null,
                      summary: () => {
                        return <TableSummary
                          fixed="bottom"></TableSummary>
                      }
                    }}
                  </Table>
                </div>
              </div>
            )}
            {footerComputed.value}
            {/*{props.footer?.()}*/}
          </div>
        </div>
      )
    }
  }
})

export default SearchTable

export const useSearchTableRefresh = (key: string, silent?: boolean) => {
  silent ? emitter.emit(`SearchTableSilentRefresh:${key}`, {}) : emitter.emit(`SearchTableRefresh:${key}`, {})
}
export const useSearchTableReload = (key: string) => {
  emitter.emit(`SearchTableReload:${key}`, {})
}

/** 表格页 */
export const useSearchTable = (config: SearchTableConfig, slots?: Record<string, any>) => {
  const tableKey = config?.key ?? uuid()
  /** 刷新数据 */
  const refresh = () => useSearchTableRefresh(tableKey)
  /** 静默刷新数据，没有loading */
  const silentRefresh = () => useSearchTableRefresh(tableKey, true)
  const dataRef = ref<any[]>([])
  const filterCompRef = ref()
  
  const getFilterState = () => {
    return filterCompRef.value?.getFilterState()
  }
  
  const setFilterState = (newState: Record<string, any>, autoRefresh = true) => {
    filterCompRef.value?.setFilterState(newState, autoRefresh)
  }
  
  const computedTable = useComputedValue(config.table!)
  
  let scrollTop = 0
  const tableRef = ref()
  const onScroll = (e: Event) => {
    scrollTop = (e.target as HTMLElement).scrollTop
  }
  
  watch(
    () => tableRef.value,
    () => {
      if (tableRef.value) {
        const el = tableRef.value?.querySelector('.null-table-body') as HTMLDivElement
        el?.addEventListener('scroll', onScroll)
      }
    }
  )
  
  onActivated(() => {
    try {
      if (dataRef.value?.length > 0) {
        if (config.onActivated) {
          // console.log('自定义 onActivated')
          config.onActivated()
        } else {
          // console.log('onActivated 静默刷新')
          silentRefresh()
        }
      }
    } catch (err) {
      // 静默失败：避免页面激活/切换时刷屏控制台
    }
    
    // @ts-ignore
    const el = tableRef.value?.querySelector('.null-table-body') as HTMLDivElement
    if (el && scrollTop >= 0) {
      el.scrollTo({
        top: scrollTop,
        behavior: 'instant'
      })
    }
  })
  
  const _Table = () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    // className 只应作用于外层 st-wrapper：若随 restConfig 扩散进 SearchTable，
    // 会以 DOM property 形式落到根 div 上并覆盖其 st-container 类，
    // 导致该层失去 display:flex/flex:1/min-height:100%，表格限高链断在这环
    const { customRequest: _unused, className: _className, ...restConfig } = config
    return (
      <div class={['st-wrapper', config.className]}
           key={tableKey} ref={tableRef}>
        <SearchTable
          tableKey={tableKey}
          dataRef={dataRef}
          {...config.props}
          {...restConfig}
        table={computedTable}
        onReset={() => {
          config.onReset?.()
        }}
        filterCompRef={filterCompRef}
      >
        {{...slots}}
      </SearchTable>
      </div>
    )
  }

  return {
    tableKey,
    refresh,
    silentRefresh,
    Table: _Table,
    dataRef,
    getFilterState,
    setFilterState
  }
}

/** 分面表格页 */
const Comp = defineComponent({
  name: 'TabSearchTable',
  props: {
    list: {
      type: Array as PropType<any[]>,
      default: () => []
    },
    // 传递给组件的
    params: {
      type: Object,
      default: () => ({})
    }
  },
  setup(props, {expose}) {
    const current = ref(0)
    
    const toggle = (index: number) => {
      current.value = index
      cachedPage[index] = true
    }
    
    expose({
      current,
      toggle
    })
    
    const cachedPage = reactive<Record<number, boolean>>({
      0: true
    })
    
    const title = (index: number) => {
      return (
        <div class="st-tabs" key={index}>
          {props.list.map((item, index) => {
            return (
              <div
                class={['st-tab-item clickable', index === current.value && '--active']}
                onClick={() => toggle(index)}
              >
                <span>
                  {item.title ??
                    item.type?.title ??
                    item.children?.[0]?.props?.title ??
                    item.props?.title ??
                    `表格 ${index + 1}`}
                </span>
              </div>
            )
          })}
        </div>
      )
    }
    return () => {
      return (
        <div class={['st-wrapper', '--tab']}>
          {title(current.value)}
          {props.list.map((item, index) => {
            if (!item.config) {
              return (
                cachedPage[index] && (
                  <item
                    {...item.params}
                    {...item.props}
                    hiddenTitle
                    hidden={index !== current.value}
                    /* exception: 动态 display 控制 keep-alive 显示，无法用 class 表达 */
                    style={{ display: index === current.value ? '' : 'none' }}
                  />
                )
              )
            }
            const show = index === current.value
            return (
              cachedPage[index] && (
                <SearchTable
                  {...item.config.props}
                  {...item.config}
                  tableKey={item.config.key || item.config.title}
                  key={index}
                  title={null}
                  /* exception: 动态 display 控制 keep-alive 显示，无法用 class 表达 */
                  style={{ display: show ? '' : 'none' }}
                ></SearchTable>
              )
            )
          })}
        </div>
      )
    }
  }
})
export const useTabSearchTable = (
  list: ReturnType<typeof useSearchTable>['Table'][] | {
    title: string;
    config: SearchTableConfig
  }[]
) => {
  return <Comp list={list.filter((i) => !!i)}/>
}

type TableAction = {
  title: string
  description?: any
  type?: 'default' | 'danger'
  disabled?: boolean
  hidden?: boolean
  /** 权限，等同于调用 hasPermission 的第一个参数，优先级低于 hidden */
  permission?: string | string[]
  icon?: any
  onClick?: () => void
  /** 使用 AuthButton 进行权限控制时的权限点，提供则优先使用 AuthButton 渲染 */
  perm?: string
  /** 权限点展示名称，默认使用 title */
  label?: string
  /** 页面路径，不传则尝试使用当前路由 */
  pagePath?: string
  /** 无权限时隐藏或禁用，默认 hide */
  hiddenMode?: 'hide' | 'disable'
}
const withToolTip = (item: any, desc: any) => {
  if (desc) return <Tooltip
    title={desc}>{item}</Tooltip>
  return item
}
export const useTableAction = (cfg: {
  align?: 'center' | 'left' | 'right'
  list: (TableAction | false | null | undefined)[]
}) => {
  const permissionStore = usePermissionStore()
  const list = (cfg.list.filter((item) => !!item) as TableAction[]).map((item) => {
    if (item.hidden) {
      return null
    }
    
    // 统一用 <a> 渲染；vPermission/perm/permission 字段在角色制模型下语义为「仅管理员可见」
    let allow = true
    if (item.vPermission !== undefined || item.perm !== undefined || item.permission !== undefined) {
      allow = permissionStore.isAdmin
    }
    
    // 根据 hiddenMode 处理无权限情况
    if (!allow && item.hiddenMode !== 'disable') {
      return null
    }
    
    const disabled = item.disabled || (!allow && item.hiddenMode === 'disable')
    
    const node = (
      <a
        class={[item.type === 'danger' && '--danger', disabled && '--disabled']}
        onClick={() => {
          if (!disabled) {
            if (item.onClick) {
              item.onClick()
            } else {
              message.info(`你点击了「${item.title}」似乎没有发生什么事情`)
            }
          }
        }}
      >
        {item.icon && typeof item.icon === 'string'
          ? <Icon name={item.icon}/>
          : item.icon}
        {item.title}
      </a>
    )
    
    return withToolTip(node, item.description)
  })
  const align = cfg.align ?? 'center'
  return (
    <div class={['st-row-actions', `st-row-actions--align-${align}`]}
         onClick={withModifiers(() => {
         }, ['stop'])}>
      {list}
    </div>
  )
}

/**
 * 获取简单的文本，如果超过100个字符(默认100)则截断
 * @param title 标题
 * @param text 文本
 * @param textLength 截断长度，默认100
 */
export const useTableLongText = (title: string, text: string, textLength: number = 100) => {
  return (
    <div
      class="st-ellipsis-text"
      onClick={() => {
        useModal({
          title: title,
          centered: true,
          content: (
            <div
              class="st-modal-long-text ui-scrollbar">
              <div
                class="st-modal-long-text-content"
                innerHTML={text}></div>
            </div>
          )
        })
      }}
    >
      <div class="st-ellipsis-text-content"
           innerHTML={getSimpleText(text)?.slice(0, textLength)}></div>
      <a class="st-ellipsis-text-btn"
         href="javascript:void(0);">
        展开
      </a>
    </div>
  )
}

const previewImages = (images: string[]) => {
  Modal.open({
    title: '图片列表',
    content: (
      <div class="st-img-preview ui-scrollbar">
        {images.map((item) => {
          return <img src={item}/>
        })}
      </div>
    )
  })
}

export const useTableImages = (images: string[], showThumbnail = false) => {
  if (!images?.length) return void 0
  return (
    <div
      class="st-img-list clickable"
      onClick={() => {
        if (images.length > 0) {
          previewImages(images)
        }
      }}
    >
      {images?.map((item) => {
        return (
          <div class="st-img-list__item">
            <img src={withImageResize(item, {
              w: 100,
              h: 100
            })}/>
          </div>
        )
      })}
    </div>
  )
}

export const useTableAddress = (address: {
  address: string
  name?: string
  longitude: number | string
  latitude: number | string
}) => {
  if (!address || !address.longitude || !address.latitude) return null
  return (
    <div
      class="color-primary--hover clickable"
      onClick={() => {
        useMapView({
          name: address.name || '',
          address: address.address,
          longitude: address.longitude,
          latitude: address.latitude
        })
      }}
    >
      <iconpark-icon
        class="st-table-address-icon"
        name="local-two"></iconpark-icon>
      {address.address}
    </div>
  )
}
