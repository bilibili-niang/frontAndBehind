import './index.scss'
import { defineComponent } from "vue"
import { Input as AntInput } from "ant-design-vue"

export default defineComponent({
  name: 'Input',
  props: {
    modelValue: { type: [String, Number], default: '' },
    placeholder: { type: String, default: undefined },
    label: { type: String, default: undefined },
    disabled: { type: Boolean, default: false },
    allowClear: { type: Boolean, default: false },
    // React antd 习惯：<Input type="textarea"> 渲染多行输入框；
    // ant-design-vue 不支持该写法，这里在包装层兼容
    type: { type: String, default: undefined },
  },
  emits: ['update:modelValue'],
  setup(props, { emit, attrs }) {
    const onUpdate = (val: string) => emit('update:modelValue', val)
    const ph = props.placeholder ?? props.label
    const commonProps = {
      value: props.modelValue as any,
      'onUpdate:value': onUpdate,
      placeholder: ph,
      disabled: props.disabled,
      allowClear: props.allowClear,
    }
    return () => {
      if (props.type === 'textarea') {
        // type/rows 等 textarea 专属属性随 attrs 透传，不能整体展开到 AntInput
        const { type: _type, ...restAttrs } = attrs as Record<string, any>
        return <AntInput.TextArea {...commonProps} rows={4} {...restAttrs} />
      }
      return <AntInput {...commonProps} {...attrs} />
    }
  },
})
