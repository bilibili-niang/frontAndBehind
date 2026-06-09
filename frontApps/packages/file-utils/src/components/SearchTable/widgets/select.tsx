import { computed, defineComponent, ref } from 'vue'
import { commonSearchTableWidgetPropsDefine } from './types'
import './styles/select.scss'

const isEmpty = (v: any) => v === '' || v === undefined || v === null

export default defineComponent({
  name: 'fw_select',
  props: commonSearchTableWidgetPropsDefine,
  setup(props) {
    const customizable = computed(() => {
      return props.config?.customizable === true
    })

    const customValue = ref<string | null>(null)
    
    const optionsRef = computed(() => {
      let options = props.config?.options ?? []
      options = (Array.isArray(options) ? options : []).slice(0)

      // 自定义值
      if (
        customizable.value &&
        !isEmpty(customValue.value) &&
        !options.find((item: any) => item?.title === customValue.value || item?.value === customValue.value)
      ) {
        options.unshift({ title: customValue.value, value: customValue.value })
      }

      return options
    })

    const isFocus = ref(false)

    return () => {
      return (
        <div class="btp__filter-widget">
          <label>{props.label}</label>
          <v-select
            {...props.config}
            modelValue={props.value ?? null}
            onUpdate:modelValue={(val: any) => props.onChange?.(val)}
            items={optionsRef.value}
            variant="outlined"
            density="compact"
            hide-details
            clearable
            placeholder={props.config?.placeholder || `请选择${props.label}`}
            onFocus={() => { isFocus.value = true }}
            onBlur={() => { isFocus.value = false }}
          />
        </div>
      )
    }
  }
})
