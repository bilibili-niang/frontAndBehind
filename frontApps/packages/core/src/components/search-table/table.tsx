import { PREFIX_CLS } from '@pkg/config'
import { Table } from '@pkg/ui'
import { type PropType, computed, defineComponent, onBeforeUnmount, onMounted } from 'vue'
import { ref } from 'vue'
import './styles/table.scss'
import './styles/pagination.scss'
import type { OmittedTableProps } from '.'

export type ITableSort = { key: string; order?: 'desc' | 'asc' }

export default defineComponent({
  name: '',
  props: {
    nativeProps: {
      type: Object as PropType<OmittedTableProps>,
      required: true
    },
    tableStickyTop: Number,
    defaultDescs: {
      type: String,
      default: 'createTime'
    }
  },
  emits: {
    sort: (sorter: ITableSort) => true
  },
  setup(props, { emit, slots }) {
    const containerRef = ref<HTMLElement>()
    const resizeObserver = ref<ResizeObserver>()
    const widthRef = ref(0)
    const heightRef = ref(0)
    /** 是否启用吸顶 thead：仅当 st-body 真正有滚动空间（数据足够多）时才启用 */
    const stickyEnabled = ref(false)

    onMounted(() => {
      resize()
      resizeObserver.value = new ResizeObserver(resize)
      resizeObserver.value.observe(containerRef.value!)
    })
    onBeforeUnmount(() => {
      resizeObserver.value?.disconnect()
      resizeObserver.value = undefined
    })
    const resize = () => {
      const width = containerRef.value!.offsetWidth
      const host = containerRef.value?.parentElement
      const height = host?.clientHeight ?? containerRef.value!.offsetHeight
      // 检测 st-body 是否有滚动条：
      //   - 有滚动条 → 启用 sticky，heightRef 反映可用高度
      //   - 无滚动条 → 禁用 sticky，heightRef = 0（避免 thead 被偏移）
      const hasScroll = host ? (host.scrollHeight > host.clientHeight + 1) : false
      const header = containerRef.value?.querySelector(`.${PREFIX_CLS}-table-header`) as HTMLElement
      const summary = containerRef.value?.querySelector(`.${PREFIX_CLS}-table-summary`) as HTMLElement
      widthRef.value = width
      stickyEnabled.value = hasScroll
      heightRef.value = hasScroll
        ? height - (header?.offsetHeight ?? 0) - (summary?.offsetHeight ?? 0) - 24
        : 0
    }

    const tableDefaultSortKeys = ['sort', 'createTime', 'updateTime']
    const columnsRef = computed(() => {
      return (props.nativeProps?.columns ?? [])
        .filter((item) => {
          return !item.hidden
        })
        .map((item) => {
          return {
            ...item,
            sorter: item.sorter ?? (tableDefaultSortKeys.includes((item as any).dataIndex) && true),
            sortDirections: item.sortDirections ?? ['descend', 'ascend'],
            defaultSortOrder:
              (item.defaultFilteredValue ?? (item as any).dataIndex === props.defaultDescs) ? 'descend' : undefined
          }
        })
    })

    const dataSourceRef = computed(() => {
      return props.nativeProps?.dataSource ?? []
    })

    const handleChange = (pagination: any, filters: any, sorter: any, context: any) => {
      emit('sort', {
        key: sorter.field,
        order: sorter.order === 'descend' ? 'desc' : sorter.order === 'ascend' ? 'asc' : undefined
      })
    }

    return () => {
      const { title, columns, dataSource, ...injectedProps } = props.nativeProps ?? {}
      // 仅在 st-body 真正有滚动空间（数据足够多）时启用 sticky，
      // 否则 antd 会给 thead 加 position: sticky; top: Xpx，
      // 但无滚动容器时 thead 会被永久偏移到 X 像素位置。
      const stickyProp = stickyEnabled.value
        ? {
            getContainer: () =>
              (document.querySelector('.ice-basic-layout__router-view-content') as HTMLElement) ||
              containerRef.value!,
            offsetHeader: (props.tableStickyTop ?? 0) + 8,
            offsetScroll: 4
          }
        : false
      return (
        <div class="st-table-area" ref={containerRef} data-sticky-top={heightRef.value}>
          <div class="st-table-inner">
            <Table
              sticky={stickyProp}
              rowKey="id"
              columns={columnsRef.value as any}
              data-source={dataSourceRef.value}
              pagination={false}
              bordered
              size="large"
              {...injectedProps}
              scroll={{
                scrollToFirstRowOnChange: true,
                // 页面未声明 scroll.x 时兜底 'max-content'：
                // 让总列宽超容器时在表格区域内横滚（tableLayout 转 fixed），
                // 而不是把 st-body / 页面容器撑出横向滚动
                x: injectedProps?.scroll?.x ?? 'max-content',
                y: stickyEnabled.value
                  ? (injectedProps?.scroll?.y ?? heightRef.value)
                  : undefined
              }}
              onChange={handleChange}
            >
              {{ ...slots }}
            </Table>
          </div>
        </div>
      )
    }
  }
})
