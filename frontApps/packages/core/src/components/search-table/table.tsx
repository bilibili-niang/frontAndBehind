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
      // 可用高度取外层宿主分配的高度：表体限高后表格总高 ≤ 宿主高度，
      // 滚动只发生在 antd 表体内部（scroll.y），避免多层嵌套滚动条
      const host = containerRef.value?.parentElement
      const height = host?.clientHeight ?? containerRef.value!.offsetHeight
      const header = containerRef.value?.querySelector(`.${PREFIX_CLS}-table-header`) as HTMLElement
      const summary = containerRef.value?.querySelector(`.${PREFIX_CLS}-table-summary`) as HTMLElement
      widthRef.value = width
      // 有实际可用空间即启用表体内滚；页面级滚动吸附（sticky）另行判断容器是否存在
      stickyEnabled.value = height > 120
      heightRef.value = height - (header?.offsetHeight ?? 0) - (summary?.offsetHeight ?? 0) - 24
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
      // 另外吸附容器必须真实存在：scroll.y 模式下表头本来就固定在表格顶部，
      // 若 getContainer 回退到一个不滚动的节点，fixed 表头克隆会悬停残影
      //（admin 新布局无 .ice-basic-layout__router-view-content 时曾出现）。
      const stickyContainer = document.querySelector(
        '.ice-basic-layout__router-view-content'
      ) as HTMLElement | null
      const stickyProp =
        stickyEnabled.value && stickyContainer
          ? {
              getContainer: () => stickyContainer,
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
