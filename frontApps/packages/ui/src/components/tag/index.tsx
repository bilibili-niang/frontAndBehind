import { defineComponent, type Slots } from 'vue'
import { Tag as AntTag } from 'ant-design-vue'
import './style.scss'

export default defineComponent({
  name: 'UiTag',
  props: {
    effect: {
      type: String as () => 'default' | 'liquid-glass' | undefined,
      default: 'liquid-glass'
    }
  },
  setup(props, { attrs, slots }: { attrs: Record<string, unknown>; slots: Slots }) {
    const className = attrs?.class as any
    const effectClass = props.effect === 'liquid-glass' ? 'ui-liquid-glass-surface' : null
    return () => <AntTag {...attrs} class={[className, effectClass]} v-slots={slots} />
  }
})
