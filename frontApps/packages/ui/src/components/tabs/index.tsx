import { defineComponent } from 'vue'
import { Tabs as AntTabs, TabPane as AntTabPane } from 'ant-design-vue'
import './style.scss'

const UiTabs = defineComponent({
  name: 'Tabs',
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

export default UiTabs
export const TabPane = AntTabPane
