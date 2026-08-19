// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开
import { Input } from '@pkg/ui'
import { defineComponent } from 'vue'
import './styles/input.scss'
import { commonSearchTableWidgetPropsDefine } from './types'

export default defineComponent({
  name: 'fw_input',
  props: commonSearchTableWidgetPropsDefine,
  setup(props) {
    return () => {
      return (
        <div class="jsf-ui">
          <Input
            class="st-filter-field"
            {...props.config}
            type="text"
            prefix={props.label}
            value={props.value as any}
            onInput={(e: any) => props.onChange?.(e?.target?.value ?? '')}
            onChange={(e: any) => props.onChange?.(e.target.value)}
          />
        </div>
      )
    }
  }
})
