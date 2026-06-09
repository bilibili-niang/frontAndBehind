import { defineComponent, ref, computed, onMounted, h } from 'vue'
import type { VNode } from 'vue'
import { request } from '@/api'
import { Tooltip } from '@pkg/ui'
import type {
  SearchTableConfig,
  SearchTableState,
  TableColumn,
  UseTableActionOptions
} from './types'

export * from './types'

export function useSearchTable(config: SearchTableConfig) {
  const state = ref<SearchTableState>({
    loading: false,
    data: [],
    total: 0,
    current: 1,
    size: config.pagination?.size || 20,
    selectedRows: [],
    filters: config.filter?.default || {}
  })

  const fetchData = async () => {
    // 调试输出移除：避免频繁请求刷屏控制台
    state.value.loading = true
    try {
      let params: any = {
        current: state.value.current,
        size: state.value.size,
        ...state.value.filters
      }

      /** 排序参数：后端使用 descs（降序）和 ascs（升序） */
      if (state.value.sortBy) {
        if (state.value.sortOrder === 'desc') {
          params.descs = state.value.sortBy
        } else {
          params.ascs = state.value.sortBy
        }
      }

      if (config.filter?.format) {
        params = config.filter.format(params)
      }
      // 调试输出移除

      let response
      if (config.customRequest) {
        response = await config.customRequest(params)
      } else if (config.requestURL) {
        if (/^https?:\/\//i.test(config.requestURL)) {
          const res = await fetch(config.requestURL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(params)
          })
          response = await res.json()
        } else {
          response = await request({
            path: config.requestURL,
            method: 'GET',
            params: params
          })
        }
      } else {
        throw new Error('Either requestURL or customRequest must be provided')
      }

      // 兼容两种响应格式: { code: 200, data: { records, total } } 或 { success: true, data: { records, total } }
      if (response.success || response.code === 200) {
        state.value.data = response.data?.records || response.data?.items || []
        state.value.total = response.data?.total || 0
        // 调试输出移除
      } else {
        console.warn('[SearchTable] 响应异常:', response)
      }
    } catch (error) {
      console.error('SearchTable fetch error:', error)
    } finally {
      state.value.loading = false
    }
  }

  const refresh = () => {
    state.value.current = 1
    fetchData()
  }

  const reload = () => {
    fetchData()
  }

  const setPage = (page: number) => {
    state.value.current = page
    fetchData()
  }

  const setPageSize = (size: number) => {
    state.value.size = size
    state.value.current = 1
    fetchData()
  }

  const setFilters = (filters: Record<string, any>) => {
    state.value.filters = { ...state.value.filters, ...filters }
    state.value.current = 1
    fetchData()
  }

  const resetFilters = () => {
    state.value.filters = config.filter?.default || {}
    state.value.current = 1
    fetchData()
  }

  /** 设置排序字段和方向 */
  const setSort = (sortBy: string | undefined, sortOrder: 'asc' | 'desc' | undefined) => {
    state.value.sortBy = sortBy
    state.value.sortOrder = sortOrder
    state.value.current = 1
    fetchData()
  }

  onMounted(() => {
    fetchData()
  })

  const Table = defineComponent({
    name: 'SearchTable',
    setup() {
      const headers = computed(() => {
        return config.columns.map(col => ({
          title: col.title,
          key: col.key || col.dataIndex,
          width: col.width,
          sortable: !!col.sortable
        }))
      })

      const renderCell = (item: any, col: TableColumn, index: number): VNode | string => {
        if (col.customRender) {
          return col.customRender({ record: item, index })
        }
        const key = col.key || col.dataIndex
        return key ? String(item[key] ?? '') : ''
      }

      const getCellStyle = (col: TableColumn) => {
        const style: Record<string, string> = {
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }
        if (col.width) {
          style.width = String(col.width)
          style.minWidth = String(col.width)
          style.maxWidth = String(col.width)
        } else {
          style.minWidth = '120px'
        }
        return style
      }

      return () => (
        <div class="search-table-wrapper">
          {(config.title || config.toolbar?.length) && (
            <div class="search-table-header d-flex align-center pa-3">
              {config.title && (
                <span class="text-h6 font-weight-medium">{config.title}</span>
              )}
              <v-spacer />
              {config.toolbar?.map((btn, idx) => (
                <v-btn
                  key={idx}
                  size="small"
                  variant={btn.variant || 'text'}
                  color={btn.color}
                  class="ml-2"
                  onClick={btn.onClick}
                >
                  {btn.icon && <v-icon icon={btn.icon} size="small" class="mr-1" />}
                  {btn.label}
                </v-btn>
              ))}
            </div>
          )}

          {config.filter?.list?.length && (
            <div class="search-table-filters pa-3 d-flex flex-wrap gap-3">
              {config.filter.list.map(filter => {
                if (filter.type === 'select') {
                  return (
                    <v-select
                      key={filter.key}
                      modelValue={state.value.filters[filter.key]}
                      onUpdate:modelValue={(val: any) => setFilters({ [filter.key]: val })}
                      label={filter.label}
                      items={filter.config?.options || []}
                      itemTitle="title"
                      itemValue="value"
                      density="compact"
                      variant="outlined"
                      hideDetails
                      style={{ width: filter.config?.width || '150px', minWidth: '120px' }}
                    />
                  )
                } else if (filter.type === 'input') {
                  return (
                    <v-text-field
                      key={filter.key}
                      modelValue={state.value.filters[filter.key]}
                      onUpdate:modelValue={(val: any) => setFilters({ [filter.key]: val })}
                      label={filter.label}
                      placeholder={filter.config?.placeholder}
                      density="compact"
                      variant="outlined"
                      hideDetails
                      style={{ width: filter.config?.width || '200px', minWidth: '150px' }}
                      appendInnerIcon="mdi-magnify"
                    />
                  )
                }
                return null
              })}
              <v-spacer />
              <v-btn size="small" variant="text" onClick={resetFilters}>
                重置
              </v-btn>
            </div>
          )}

          <v-data-table
            items={state.value.data}
            headers={headers.value}
            loading={state.value.loading}
            itemsPerPage={state.value.size}
            page={state.value.current}
            onUpdate:page={setPage}
            onUpdate:itemsPerPage={setPageSize}
            itemsPerPageOptions={config.pagination?.sizes || [10, 20, 50, 100]}
            showCurrentPage
            showSelect={false}
            hover
            fixedHeader
            height={config.table?.scroll?.y || 'calc(100vh - 300px)'}
            itemsLength={state.value.total}
            sortBy={state.value.sortBy || ''}
            sortDesc={state.value.sortOrder === 'desc'}
            onUpdate:sortBy={(val: string) => setSort(val || undefined, state.value.sortOrder || 'desc')}
            onUpdate:sortDesc={(desc: boolean) => setSort(state.value.sortBy, desc ? 'desc' : 'asc')}
          >
            {{
              item: (slotProps: any) => {
                const item = slotProps.item
                const index = slotProps.index
                return (
                  <tr
                    onClick={() => config.onRowClick?.(item)}
                    onContextmenu={(e: MouseEvent) => {
                      if (config.onRowContextmenu) {
                        e.preventDefault()
                        config.onRowContextmenu(item, e)
                      }
                    }}
                  >
                    {config.columns.map(col => (
                      <td
                        key={col.key || col.dataIndex}
                        style={getCellStyle(col)}
                      >
                        {renderCell(item, col, index)}
                      </td>
                    ))}
                  </tr>
                )
              },
              bottom: () => (
                <div class="d-flex align-center justify-space-between pa-2" style={{ flexWrap: 'wrap', gap: '8px' }}>
                  <span class="text-caption text-grey">
                    共 {state.value.total} 条记录
                  </span>
                  <v-pagination
                    modelValue={state.value.current}
                    onUpdate:modelValue={setPage}
                    length={Math.ceil(state.value.total / state.value.size) || 1}
                    totalVisible={7}
                    size="small"
                    density="compact"
                    style={{ flexShrink: 0 }}
                  />
                </div>
              )
            }}
          </v-data-table>
        </div>
      )
    }
  })

  return {
    Table,
    refresh,
    reload,
    setPage,
    setPageSize,
    setFilters,
    resetFilters,
    setSort,
    state
  }
}

export function useTableAction(options: UseTableActionOptions): VNode {
  return (
    <div class="d-flex align-center">
      {options.list.map((action, idx) => (
        <Tooltip title={action.title} key={idx}>
          <v-btn
            size="small"
            variant="text"
            color={action.color}
            class="mr-1"
            onClick={action.onClick}
          >
            {action.icon || action.title}
          </v-btn>
        </Tooltip>
      ))}
    </div>
  )
}
