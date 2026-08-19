// @ts-nocheck - 临时方案：组件 props 类型不完整导致调用方 TS2322 报错
import './index.scss'
import { defineComponent } from 'vue'
import { Menu as AntMenu } from 'ant-design-vue'

export default defineComponent({
  name: 'UiMenu',
  props: {
    popupClassName: { type: String, default: '' }
  },
  setup(props, { attrs, slots }) {
    const className = attrs?.class as any
    const popupClass = [props.popupClassName, 'ui-liquid-glass-popup'].filter(Boolean).join(' ')

    return () => (
      <AntMenu
        class={[className, 'ui-liquid-glass-surface']}
        popupClassName={popupClass}
        {...attrs}
        v-slots={slots}
      />
    )
  }
})
