import { defineComponent } from 'vue'
import { commonSearchTableWidgetPropsDefine } from './types'
import './styles/input.scss'

export default defineComponent({
  name: 'fw_input',
  props: commonSearchTableWidgetPropsDefine,
  setup(props) {
    return () => {
      return (
        <div class="btp__filter-widget">
          <label>{props.label}</label>
          <v-text-field
            {...props.config}
            modelValue={props.value || ''}
            onUpdate:modelValue={(val: any) => props.onChange?.(val)}
            variant="outlined"
            density="compact"
            hide-details
            placeholder={props.config?.placeholder || `请输入${props.label}`}
          />
        </div>
      )
    }
  }
})
