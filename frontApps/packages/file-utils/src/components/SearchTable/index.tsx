import {
  computed,
  defineComponent,
  getCurrentInstance,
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
  withModifiers,
  h
} from 'vue'

import type {
  TableColumn,
  FilterDefine,
  RequestParams,
  ResponsePaginationData,
  SearchTableConfig,
  TableAction
} from './types'
import { QueryDic, getColumnWidth } from './utils'
import { snakeCase } from 'lodash'
import Filter from './Filter'
import './styles/style.scss'

// 简单的 emitter 实现
const emitter = {
  events: {} as Record<string, Function[]>,
  on(event: string, callback: Function) {
    if (!this.events[event]) this.events[event] = []
    this.events[event].push(callback)
  },
  off(event: string) {
    delete this.events[event]
  },
  emit(event: string, ...args: any[]) {
    this.events[event]?.forEach(cb => cb(...args))
  }
}

// 简单的 uuid 实现
const uuid = () => Math.random().toString(36).substring(2) + Date.now().toString(36)

// 请求封装
const request = async (config: { url?: string; method?: string; params?: any }): Promise<any> => {
  const { url, method = 'get', params } = config
  if (!url) throw new Error('URL is required')

  const queryString = params ? '?' + new URLSearchParams(params).toString() : ''
  const response = await fetch(url + queryString, { method })

  if (!response.ok) {
    throw new Error(`请求失败: ${response.status}`)
  }

  return response.json()
}

// 渲染任意节点
const renderAnyNode = (node: any): any => {
  if (typeof node === 'function') return node()
  return node
}

const SearchTable = defineComponent({
  name: 'SearchTable',
  props: {
    tableKey: { type: String },
    dataRef: {},
    toolbar: {},
    toolbarHidden: { type: Boolean },
    title: {},
    titleBehind: {},
    filter: { type: Object as PropType<FilterDefine> },
    filterFront: {},
    filterBehind: {},
    requestURL: { type: String },
    exportURL: { type: String },
    customRequest: { type: Function },
    defaultDescs: { type: String },
    table: { type: Object, default: () => ({}) },
    customTable: {},
    dataSourceFormat: { type: Function },
    footer: { type: Function },
    rowSelection: { type: Object, default: () => ({}) },
    filterCompRef: { type: Object as PropType<Ref> },
    onInterceptRequest: { type: Function },
    onInterceptResponse: { type: Function },
    initialSize: { type: Number, default: 20 },
    multiple: { type: Function },
    multipleValue: { type: Object, default: () => ({ value: [] }) }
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
  setup(props, { emit, attrs, slots }) {
    const isLoading = ref(false)
    const dataSourceRef = ref([])

    if (props?.multiple) {
      console.log('开启了多选!')
    }

    const dataSource = computed(() => {
      try {
        return props.dataSourceFormat?.(dataSourceRef.value) ?? dataSourceRef.value
      } catch {
        return dataSourceRef.value
      }
    })

    const pagination = reactive({
      size: props.initialSize ?? 20,
      current: 1,
      total: 0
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
      if (!props.requestURL && !props.customRequest) {
        console.warn('请设置 requestURL 或 customRequest')
        return Promise.reject()
      }
      if (!silent.value) {
        isLoading.value = true
      }
      try {
        const onResolveHandler = (res: any) => {
          try {
            if (props.onInterceptResponse) {
              res.data = props.onInterceptResponse(res.data)
            }
          } catch (err) {
            console.log(err)
          }

          successRef.value = true
          errorRef.value = false
          isLoading.value = false

          if (Array.isArray(res.data)) {
            dataSourceRef.value = res.data
          } else {
            try {
              dataSourceRef.value = res.data.records
              pagination.total = res.data.total
              // 不再覆盖用户选择的分页大小，保持前端状态
              // pagination.size = res.data.size
              if (res.data.current) {
                pagination.current = res.data.current
              }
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
        }
        const onErrorHandler = (err: any) => {
          errorRef.value = true
          successRef.value = false
          dataSourceRef.value = []
          isLoading.value = false
        }

        let requestParams = {
          current: pagination.current,
          size: pagination.size,
          ...sorterRef.value,
          ...params
        }

        if (props.onInterceptRequest) {
          try {
            requestParams = props.onInterceptRequest(requestParams)
          } catch (err) {
            console.log(err)
          }
        }

        requestParamsTemp = requestParams

        if (props.customRequest) {
          try {
            return props.customRequest(requestParams).then(onResolveHandler).catch(onErrorHandler)
          } catch (e) {
            console.log('e:', e)
          }
        } else {
          return request({
            url: props.requestURL,
            method: 'get',
            params: requestParams
          })
            .then(onResolveHandler)
            .catch(onErrorHandler)
        }
      } catch (err) {
        isLoading.value = false
      }
    }

    const onSearch = (payload: Record<string, any>) => {
      pagination.current = 1
      fetchData({ ...payload })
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

      // 构建新的请求参数，包含更新后的分页信息
      const newParams = {
        current: page,
        size: size,
        ...sorterRef.value
      }

      fetchData(newParams)
    }

    const handleSort = (sortBy: string | string[], sortDesc: boolean | boolean[]) => {
      sorterRef.value = { descs: undefined, ascs: undefined }
      const key = Array.isArray(sortBy) ? sortBy[0] : sortBy
      const desc = Array.isArray(sortDesc) ? sortDesc[0] : sortDesc
      if (key) {
        sorterRef.value[desc ? 'descs' : 'ascs'] = snakeCase(key)
      }
      fetchData()
    }

    const handleExport = () => {
      const { current, size, ...exportParams } = requestParamsTemp

      const exportURL = props.exportURL ? props.exportURL : props.requestURL?.replace(/(\?.*)?$/, '/export$1')

      request({
        url: exportURL,
        method: 'get',
        params: exportParams
      })
        .then((res: any) => {
          if (res.code === 200) {
            console.log('导出成功:', res.msg || '已创建导出任务')
          } else {
            console.error('该表格不支持导出')
          }
        })
        .catch((err) => {
          console.error('该表格不支持导出')
        })
    }
    const isFullScreen = ref(false)

    const isRouteComponent = () => {
      const instance = getCurrentInstance()
      return (
        instance &&
        instance.appContext.config.globalProperties.$route !== undefined &&
        instance.appContext.config.globalProperties.$router !== undefined
      )
    }

    const a = isRouteComponent()
      ? { meta: { title: '' } } as any // 简化处理，不使用 store
      : undefined

    const computedColumns = computed(() => {
      let tempColumn = (props.table?.columns || props.table?.value?.columns || []).map((column: any) => {
        const baseColumn = {
          title: column.title,
          key: column.key || column.dataIndex,
          value: (item: any) => item[column.key || column.dataIndex],
          width: column.width,
          sortable: column.sorter ?? true,
          align: column.align || 'start',
          ...(column.fixed ? { fixed: column.fixed } : {})
        }

        return {
          ...baseColumn,
          customRender: column.customRender
            ? (...args: any[]) => {
              try {
                return column.customRender(...args)
              } catch (err) {
                console.log(err)
                return null
              }
            }
            : undefined
        }
      })

      if (props?.multiple) {
        tempColumn = [
          {
            dataIndex: 'selection',
            title: '选择',
            width: 80,
            align: 'center',
            customRender: (value: any) => {
              return (
                <v-checkbox
                  modelValue={props.multipleValue.value.includes(value.record.id)}
                  onChange={() => {
                    props!.multiple!(value)
                  }}
                ></v-checkbox>
              )
            }
          },
          ...tempColumn
        ]

        tempColumn = tempColumn.filter((col: any) => {
          const titleText = typeof col.title === 'string' ? col.title : ''
          const key = col.key
          const dataIndex = col.dataIndex
          if (col.hidden) return false
          return !(titleText === '操作' || key === 'actions' || dataIndex === 'actions')
        })
      }

      return getColumnWidth(tempColumn, dataSource.value)
    })

    const isAllChecked = computed(() => {
      if (!props.multiple) {
        return false
      } else {
        return dataSource.value.length == props.multipleValue.value.length
      }
    })

    const footerComputed = computed(() => {
      if (props.multiple) {
        return (
          <div class="multiple-footer d-flex align-center justify-space-between pa-4">
            <div class="check-all d-flex align-center">
              <v-checkbox
                style="transform:scale(1.5)"
                onChange={() => {
                  props!.multiple!(dataSource.value)
                }}
                modelValue={isAllChecked.value}
              ></v-checkbox>
              <span class="ml-4">全选本页： {props.multipleValue.value.length}／{dataSource.value?.length} 个</span>
            </div>
            <v-btn
              color="primary"
              onClick={() => {
                props!.multiple!('over')
              }}
            >
              完成添加
            </v-btn>
          </div>
        )
      } else {
        return props?.footer?.()
      }
    })

    return () => {
      const title =
        (slots.title?.(a?.meta?.title) ?? typeof props.title === 'function')
          ? (props.title as Function)(a?.meta?.title)
          : props.title

      return (
        <div class={['base-table-page-container', isFullScreen.value && 'fullscreen']}>
          <div class="base-table-page">
            <div class="btp__header">
              {!props.toolbarHidden && (
                <div class="btp__toolbar d-flex align-center justify-space-between pa-4">
                  <h2 class="text-h6">
                    {typeof title === 'string' ? title : (a?.meta?.title || title?.title || '')}&emsp;
                    {renderAnyNode(props.titleBehind) ?? slots.titleBehind?.()}
                  </h2>

                  <div class="btp__toolbar-content">
                    {Array.isArray(props.toolbar)
                      ? props.toolbar.map((item: any, index: number) => (
                        <v-btn
                          key={index}
                          icon={item.icon}
                          size="small"
                          variant="text"
                          onClick={item.onClick}
                          class="mr-2"
                        >
                          {item.label}
                        </v-btn>
                      ))
                      : (slots.toolbar?.() ?? props.toolbar)
                    }
                  </div>
                  <div class="btp__toolbar-split"/>
                  <div class="btp__settings d-flex align-center gap-2">
                    <div
                      class={['btp__setting-btn clickable btp__export-button', props.exportURL && 'custom-export']}
                      onClick={handleExport}
                    >
                      <v-icon icon="mdi-download" size="small"/>
                      <span class="ml-1">导出</span>
                    </div>
                    <div
                      class={['btp__setting-btn clickable', isFullScreen.value && 'active']}
                      onClick={() => (isFullScreen.value = !isFullScreen.value)}
                    >
                      <v-icon icon={isFullScreen.value ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'} size="small"/>
                      <span class="ml-1">{isFullScreen.value ? '退出全屏' : '全屏'}</span>
                    </div>
                    <div class="btp__setting-btn disabled" onClick={() => console.info('设置表格，暂未支持')}>
                      <v-icon icon="mdi-cog" size="small"/>
                      <span class="ml-1">设置</span>
                    </div>
                  </div>
                </div>
              )}
              {renderAnyNode(props.filterFront) ?? slots.filterFront?.()}

              {/* Filter 筛选表单 */}
              {props.filter?.list?.length > 0 && (
                <Filter
                  ref={props.filterCompRef as any}
                  filter={props.filter}
                  defaultState={props.filter?.default || {}}
                  onSearch={(payload: Record<string, any>) => {
                    onSearch(payload)
                  }}
                  onReset={() => {
                    emit('reset')
                  }}
                />
              )}

              {renderAnyNode(props.filterBehind) ?? slots.filterBehind?.()}
              <div class="btp__footer d-flex align-center justify-space-between pa-4">
                {isLoading.value ? (
                  <strong class="btp__summary">正在查找中，请稍候...</strong>
                ) : successRef.value ? (
                  <strong class="btp__summary d-flex align-center">
                    <v-icon icon="mdi-check-circle" color="success" size="small" class="mr-1"/>
                    <span>共查找到 {pagination.total || dataSourceRef.value.length} 条数据</span>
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
                  <div class="btp__error d-flex align-center">
                    <v-icon icon="mdi-alert-circle" color="error" class="mr-1"/>
                    <strong>抱歉，出现了错误，请稍后重试。</strong>
                  </div>
                ) : (
                  ''
                )}

                <div class="btp__pagination-wrapper">
                  <v-pagination
                    modelValue={pagination.current}
                    length={Math.ceil(pagination.total / pagination.size)}
                    total-visible={5}
                    density="compact"
                    onUpdate:modelValue={(page: number) => onPaginationChange(page, pagination.size)}
                  ></v-pagination>

                  <v-select
                    modelValue={pagination.size}
                    items={[
                      { title: '20 条/页', value: 20 },
                      { title: '50 条/页', value: 50 },
                      { title: '200 条/页', value: 200 },
                      { title: '1000 条/页', value: 1000 }
                    ]}
                    density="compact"
                    variant="outlined"
                    hide-details
                    style={{ width: '110px' }}
                    onUpdate:modelValue={(size: number) => onPaginationChange(1, size)}
                  ></v-select>
                </div>
              </div>
            </div>
            {(props.customTable as any)?.(dataSource.value, { loading: isLoading.value }) ?? (
              <v-data-table
                ref={tableRef}
                items={dataSource.value}
                headers={computedColumns.value.filter((col: any) => !col.hidden)}
                item-value="id"
                density="compact"
                loading={isLoading.value}
                hide-default-footer
                onUpdate:sortBy={handleSort}
              >
                {{
                  ...slots,
                  title: null,
                  // 为每个有 customRender 的列生成 slot
                  ...Object.fromEntries(
                    computedColumns.value
                                   .filter((col: any) => col.customRender && !col.hidden)
                                   .map((col: any) => [
                                     `item.${col.key || col.dataIndex}`,
                                     ({ item, index }: { item: any; index: number }) =>
                                       col.customRender({ record: item, index, renderIndex: index, column: col })
                                   ])
                  )
                }}
              </v-data-table>
            )}
            {footerComputed.value}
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
  const refresh = () => useSearchTableRefresh(tableKey)
  const silentRefresh = () => useSearchTableRefresh(tableKey, true)
  const dataRef = ref<any[]>([])
  const filterCompRef = ref()

  const getFilterState = () => {
    return filterCompRef.value?.getFilterState()
  }

  const setFilterState = (newState: Record<string, any>, autoRefresh = true) => {
    filterCompRef.value?.setFilterState(newState, autoRefresh)
  }

  let scrollTop = 0
  const tableRef = ref()
  const onScroll = (e: Event) => {
    scrollTop = (e.target as HTMLElement).scrollTop
  }

  watch(
    () => tableRef.value,
    () => {
      if (tableRef.value) {
        const el = tableRef.value?.querySelector('.v-table__wrapper') as HTMLDivElement
        el?.addEventListener('scroll', onScroll)
      }
    }
  )

  onActivated(() => {
    try {
      if (dataRef.value?.length > 0) {
        if (config.onActivated) {
          config.onActivated()
        } else {
          silentRefresh()
        }
      }
    } catch (err) {
      console.log('onActivated 静默刷新失败：', err)
    }

    const el = tableRef.value?.querySelector('.v-table__wrapper') as HTMLDivElement
    if (el && scrollTop >= 0) {
      el.scrollTo({
        top: scrollTop,
        behavior: 'instant' as any
      })
    }
  })

  const _Table = () => (
    <div class={['base-table-page-wrapper', config.className]} key={tableKey} ref={tableRef}>
      <SearchTable
        tableKey={tableKey}
        dataRef={dataRef}
        title={config.title}
        toolbar={config.toolbar}
        toolbarHidden={config.toolbarHidden}
        filter={config.filter}
        table={{
          ...config.table,
          columns: config.columns || config.table?.columns || []
        }}
        requestURL={config.requestURL}
        exportURL={config.exportURL}
        customRequest={config.customRequest}
        defaultDescs={config.defaultDescs}
        dataSourceFormat={config.dataSourceFormat}
        onInterceptRequest={config.onInterceptRequest}
        onInterceptResponse={config.onInterceptResponse}
        onReset={config.onReset}
        initialSize={config.initialSize}
        multiple={config.multiple}
        multipleValue={config.multipleValue}
        filterCompRef={filterCompRef}
        v-slots={slots}
      />
    </div>
  )

  return {
    tableKey,
    refresh,
    silentRefresh,
    reload: () => useSearchTableReload(tableKey),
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
    params: {
      type: Object,
      default: () => ({})
    }
  },
  setup(props, { expose }) {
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
        <div class="btp__tab d-flex" key={index}>
          {props.list.map((item, index) => {
            return (
              <div
                class={['btp__tab-item clickable pa-3', index === current.value && '--active']}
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
        <div class="base-table-page-wrapper --tab">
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
                    style={index !== current.value ? 'display:none' : ''}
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
                  v-show={show}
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
  list: ReturnType<typeof useSearchTable>['Table'][] | { title: string; config: SearchTableConfig }[]
) => {
  return <Comp list={list.filter((i) => !!i)}/>
}

type _TableAction = {
  title: string
  description?: any
  type?: 'default' | 'danger'
  disabled?: boolean
  hidden?: boolean
  permission?: string | string[]
  icon?: any
  onClick?: () => void
  perm?: string
  label?: string
  pagePath?: string
  hiddenMode?: 'hide' | 'disable'
}

const withToolTip = (item: any, desc: any) => {
  if (desc) return <v-tooltip text={desc}>{item}</v-tooltip>
  return item
}

export const useTableAction = (cfg: {
  align?: 'center' | 'left' | 'right'
  list: (_TableAction | false | null | undefined)[]
}) => {
  const list = (cfg.list.filter((item) => !!item) as _TableAction[]).map((item) => {
    if (item.hidden) {
      return null
    }

    let allow = true
    // 简化权限处理
    if (item.perm) {
      allow = true // 实际应该检查权限
    } else if (item.permission !== undefined) {
      allow = true // 实际应该检查权限
    }

    if (!allow && item.hiddenMode !== 'disable') {
      return null
    }

    const disabled = item.disabled || (!allow && item.hiddenMode === 'disable')

    const node = (
      <a
        style="white-space:nowrap;"
        class={[item.type === 'danger' && 'text-error', disabled && 'text-disabled']}
        onClick={() => {
          if (!disabled) {
            if (item.onClick) {
              item.onClick()
            } else {
              console.info(`你点击了「${item.title}」似乎没有发生什么事情`)
            }
          }
        }}
      >
        {item.icon}
        {item.title}
      </a>
    )

    return withToolTip(node, item.description)
  })
  const align = cfg.align === 'left' ? 'flex-start' : cfg.align === 'right' ? 'flex-end' : 'center'
  return (
    <div class="base-table-actions d-flex" style={{ justifyContent: align }} onClick={withModifiers(() => {
    }, ['stop'])}>
      {list}
    </div>
  )
}

/**
 * 获取简单的文本，如果超过100个字符(默认100)则截断
 */
export const useTableLongText = (title: string, text: string, textLength: number = 100) => {
  return (
    <div
      class="base-table-long-text"
      onClick={() => {
        // 使用 v-dialog 替代 Modal
        console.log('查看长文本:', title)
      }}
    >
      <div class="base-table-long-text-content">{text?.slice(0, textLength)}</div>
      <a class="base-table-long-text-btn" href="javascript:void(0);">
        查看
      </a>
    </div>
  )
}

const usePreviewImages = (images: string[]) => {
  console.log('预览图片:', images)
}

export const useTableImages = (images: string[], showThumbnail = false) => {
  if (!images?.length) return void 0
  return (
    <div
      class="base-table-images clickable d-flex gap-2"
      onClick={() => {
        if (images.length > 0) {
          usePreviewImages(images)
        }
      }}
    >
      {images?.map((item) => {
        return (
          <div class="base-table-images__item">
            <img src={item} style={{ width: '100px', height: '100px', objectFit: 'cover' }}/>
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
      class="clickable"
      onClick={() => {
        console.log('查看地图:', address)
      }}
    >
      <v-icon icon="mdi-map-marker" size="small" class="mr-1"/>
      {address.address}
    </div>
  )
}
