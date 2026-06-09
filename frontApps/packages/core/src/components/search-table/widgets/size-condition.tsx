import {defineComponent} from 'vue'
import {InputNumber, Select} from '@pkg/ui'
import {
  commonSearchTableWidgetPropsDefine
} from './types'

type SizeConditionValue = {
  operator?: 'gte' | 'lte' | 'eq'
  value?: number
}

export default defineComponent({
  name: 'SearchTableSizeConditionWidget',
  props: commonSearchTableWidgetPropsDefine,
  setup(props) {
    return () => {
      const current = (props.value || {}) as SizeConditionValue
      const operator = current.operator || 'gte'
      const value = Number(current.value || 0) || undefined
      
      return (
        <div
          class="btp-size-condition btp__filter-widget">
          <label>大小条件</label>
          <Select
            class="btp-size-condition__op-select"
            value={operator}
            options={[
              {label: '大于等于', value: 'gte'},
              {label: '小于等于', value: 'lte'},
              {label: '等于', value: 'eq'}
            ]}
            suffixIcon={null}
            onUpdate:value={(next: 'gte' | 'lte' | 'eq') => {
              props.onChange({
                operator: next,
                value: current.value
              })
            }}
          />
          <InputNumber
            class="btp-size-condition__val-input"
            value={value}
            min={0}
            precision={2}
            controls={false}
            placeholder="文件大小(MB)"
            onUpdate:value={(next: number | null) => {
              props.onChange({
                operator,
                value: next ?? undefined
              })
            }}
          />
        </div>
      )
    }
  }
})
