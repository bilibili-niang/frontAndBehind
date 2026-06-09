import './style.scss'
import { defineComponent } from 'vue'
import { Checkbox as AntCheckbox, CheckboxGroup as AntCheckboxGroup } from 'ant-design-vue'

const Checkbox = defineComponent({
  name: 'UiCheckbox',
  props: {
    effect: {
      type: String as () => 'default' | 'liquid-glass' | undefined,
      default: 'liquid-glass'
    }
  },
  setup(props, { attrs, slots }) {
    const className = attrs?.class as any
    const effectClass = props.effect === 'liquid-glass' ? 'ui-liquid-glass-surface' : null
    return () => <AntCheckbox {...attrs} class={[className, effectClass]} v-slots={slots} />
  }
})

const CheckboxGroup = defineComponent({
  name: 'UiCheckboxGroup',
  props: {
    effect: {
      type: String as () => 'default' | 'liquid-glass' | undefined,
      default: 'liquid-glass'
    }
  },
  setup(props, { attrs, slots }) {
    const className = attrs?.class as any
    const effectClass = props.effect === 'liquid-glass' ? 'ui-liquid-glass-surface' : null
    return () => <AntCheckboxGroup {...attrs} class={[className, effectClass]} v-slots={slots} />
  }
})

export { Checkbox, CheckboxGroup }
export default Checkbox
