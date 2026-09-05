import { defineComponent } from 'vue'
import { Select as AntSelect, type SelectProps } from 'ant-design-vue'
import './style.scss'

export default defineComponent({
  name: 'UiSelect',
  props: {
    popupClassName: { type: String, default: '' },
    dropdownClassName: { type: String, default: '' }
  },
  setup(props, { attrs, slots }) {
    const className = attrs?.class as any
    const popupClass = [props.popupClassName, props.dropdownClassName, 'ui-liquid-glass-popup'].filter(Boolean).join(' ')

    console.log('[UiSelect] setup, attrs:', attrs)

    return () => {
      try {
        return (
          <AntSelect
            class={[className, 'ui-liquid-glass-surface']}
            popupClassName={popupClass}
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
