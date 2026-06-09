import { computed, defineComponent, nextTick, onMounted, type PropType, reactive, ref } from 'vue'
import './styles/grid.scss'
import './styles/filter.scss'

import Input from './widgets/input'
import Select from './widgets/select'
import { QueryDic } from './utils'

/**
 * 已实现的筛选控件字典
 * 
 * 当前支持:
 * - input: 文本输入框
 * - select: 下拉选择
 * 
 * 扩展方法:
 * 1. 在 src/components/SearchTable/widgets/ 目录创建新控件
 * 2. 在此处导入并添加到 widgets 对象
 * 3. 更新 types.ts 中的 FilterWidgetType 类型定义
 */
const widgets = {
  input: Input,   // 文本输入
  select: Select  // 下拉选择
}

type FilterWidgetType = keyof typeof widgets

export default defineComponent({
  name: 'SearchTableFilter',
  props: {
    filter: {
      type: Object as PropType<any>
    },
    defaultState: {
      type: Object,
      default: () => ({})
    }
  },
  emits: {
    search: (payload: any) => true,
    reset: () => true
  },
  setup(props, { emit, expose }) {
    const isFullDose = ref(false)
    
    const filteredList = computed(() => {
      return (props.filter?.list || []).filter((item: any) => {
        return !item.hidden
      })
    })
    
    const listRef = computed(() => {
      const list = filteredList.value
      
      if (isFullDose.value) {
        return list
      }
      
      const fixedList = list.filter((item: any) => !!item.fixed)
      if (fixedList.length === 0) {
        return list.slice(0, 2)
      }
      
      return fixedList
    })

    const state = reactive<Record<string, any>>({ ...props.defaultState })

    const getWidget = (item: any) => {
      const { key, label, type, config, widget } = item
      const targetWidget = widget ?? (type ? (widgets as any)[type] : null)

      let withWrap = item.withWrap

      if (widget) {
        withWrap = withWrap ?? true
      }

      if (!targetWidget) {
        return (
          <div class="btp__filter-widget">
            <label style="color: orange">找不到控件 "{type}" 请检查配置</label>
          </div>
        )
      }

      const onChange = (value: any) => {
      state[key] = value
      // select 类型选择后自动触发搜索（等待响应式更新完成）
      if (type === 'select' || item.type === 'select') {
        nextTick(() => onSearch())
      }
    }

      const Comp = <targetWidget label={label} config={config} value={state[key]} onChange={onChange}/>
      
      return withWrap ? (
        <div class="btp__filter-widget">
          <label>{label}</label>
          {Comp}
        </div>
      ) : (
        Comp
      )
    }

    const onSearch = () => {
      emit('search', getFilterState())
      emit('reset')
    }

    const getFilterState = () => {
      const payload: Record<string, any> = {}
      Object.keys(state).forEach((key) => {
        const value = state[key]
        
        if (value !== undefined && value !== null && value !== '') {
          payload[key] = value
        }
      })
      return props.filter?.format?.(payload) ?? payload
    }

    const setFilterState = (newState: Record<string, any>, autoRefresh = true) => {
      for (const key in state) {
        delete state[key]
      }
      Object.assign(state, newState)
      if (autoRefresh) {
        onSearch()
      }
    }

    expose({
      getFilterState,
      setFilterState
    })

    const onReset = () => {
      for (const key in state) {
        delete state[key]
      }
      onSearch()
    }

    onMounted(() => {
      if (props.filter?.default) {
        Object.assign(state, props.filter.default)
      }
      onSearch()
    })

    return () => {
      return (
        <div class={['btp__filter btp-grid', isFullDose.value && '--full']}>
          {listRef.value.map((item: any) => {
            return (
              <div
                class={['btp__filter-item', `btp-grid-col-${item.flex ?? 6}`]}
                style={{
                  minWidth: item.minWidth ? `${item.minWidth}px` : undefined,
                  maxWidth: item.maxWidth ? `${item.maxWidth}px` : undefined
                }}
              >
                {getWidget(item)}
              </div>
            )
          })}
          
          <div class="btp__filter-search">
            <v-btn
              class="btp__filter-btn"
              color="primary"
              size="small"
              prepend-icon="mdi-magnify"
              onClick={onSearch}
            >
              搜索
            </v-btn>
            
            <v-btn
              class="btp__filter-btn --reset"
              variant="outlined"
              size="small"
              onClick={onReset}
            >
              重置
            </v-btn>
            
            {(isFullDose.value ? true : listRef.value.length < (filteredList.value.length ?? 0)) && (
              <a
                class="btp__filter-fold"
                href="javascript:void(0);"
                onClick={() => (isFullDose.value = !isFullDose.value)}
              >
                <v-icon icon={isFullDose.value ? 'mdi-chevron-up' : 'mdi-chevron-down'} size="small"></v-icon>
                {isFullDose.value ? '收起' : '全量筛选'}
              </a>
            )}
          </div>
        </div>
      )
    }
  }
})
