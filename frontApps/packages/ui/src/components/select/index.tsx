import { defineComponent } from 'vue'
import { Select as AntSelect, type SelectProps } from 'ant-design-vue'
import './style.scss'

export default defineComponent({
  name: 'UiSelect',
  props: {
    // JSX 里 v-model={x} 编译为 modelValue；antd Select 只认 value/onUpdate:value，
    // 这里对齐 Input 封装做映射，否则 v-model 是死绑定（初始值不显示、回显失效）
    modelValue: { type: [String, Number, Array] as any, default: undefined },
    popupClassName: { type: String, default: '' },
    dropdownClassName: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit, attrs, slots }) {
    const className = attrs?.class as any
    const popupClass = [props.popupClassName, props.dropdownClassName, 'ui-liquid-glass-popup'].filter(Boolean).join(' ')
    const onUpdateValue = (val: any) => emit('update:modelValue', val)

    return () => {
      try {
        return (
          <AntSelect
            class={[className, 'ui-liquid-glass-surface']}
            popupClassName={popupClass}
            value={props.modelValue}
            onUpdate:value={onUpdateValue}
            {...attrs}
            v-slots={slots}
          />
        )
      } catch (e) {
        console.error('[UiSelect] render error:', e, 'attrs:', attrs)
        return null
      }
    }
  }
})

export { type SelectProps }
