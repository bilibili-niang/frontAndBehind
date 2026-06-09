import './index.scss'
import { defineComponent } from 'vue'
import { Radio as AntRadio } from 'ant-design-vue'

const Radio = defineComponent({
  name: 'UiRadio',
  props: {
    effect: {
      type: String as () => 'default' | 'liquid-glass' | undefined,
      default: 'liquid-glass'
    }
  },
  setup(props, { attrs, slots }) {
    const className = attrs?.class as any
    const effectClass = props.effect === 'liquid-glass' ? 'ui-liquid-glass-surface' : null
    return () => <AntRadio {...attrs} class={[className, effectClass]} v-slots={slots} />
  }
})

export default Radio
