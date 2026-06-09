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
