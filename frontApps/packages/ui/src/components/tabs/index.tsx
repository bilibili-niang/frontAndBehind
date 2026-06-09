import { defineComponent } from 'vue'
import { Tabs as AntTabs } from 'ant-design-vue'
import './style.scss'

export default defineComponent({
  name: 'UiTabs',
  props: {
    popupClassName: { type: String, default: '' }
  },
  setup(props, { attrs, slots }) {
    const className = attrs?.class as any
    const popupClass = [props.popupClassName, 'ui-liquid-glass-popup'].filter(Boolean).join(' ')

    return () => (
      <AntTabs
        class={[className, 'ui-liquid-glass-surface']}
        popupClassName={popupClass}
        {...attrs}
        v-slots={slots}
      />
    )
  }
})
