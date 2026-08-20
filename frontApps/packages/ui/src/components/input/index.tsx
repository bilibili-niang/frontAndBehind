import './index.scss'
import { defineComponent } from 'vue'
import { Input as AntInput } from 'ant-design-vue'

/**
 * UiInput: 继承 antd Input 全部 props（size、type、onPressEnter、prefix、suffix、addonBefore 等），
 * 自定义 modelValue/label 字段，其他属性通过 attrs 透传。
 * 修复历史：原版 props 仅 5 个，导致 size/type/onPressEnter 等使用时报 TS2322，现继承 AntInput.props。
 */
export default defineComponent({
  name: 'UiInput',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: ((AntInput as any).props ? (AntInput as any).props : {}) as any,
  emits: ['update:modelValue', 'pressEnter', 'change', 'focus', 'blur'],
  setup(props, { emit, attrs }: { emit: any; attrs: any }) {
    const onUpdate = (val: string) => emit('update:modelValue', val)
    return () => (
      <AntInput
        value={(props as any).modelValue}
        onUpdate:value={onUpdate}
        {...(props as any)}
        {...attrs}
        v-slots={(attrs as any).vSlots}
      />
    )
  }
})
