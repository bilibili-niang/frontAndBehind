import { defineComponent, type Slots } from 'vue'
import { Tag as AntTag } from 'ant-design-vue'
import './style.scss'

export default defineComponent({
  name: 'UiTag',
  props: {
    effect: {
      type: String as () => 'default' | 'liquid-glass' | undefined,
      default: 'liquid-glass'
    },
    size: {
      type: String as () => 'default' | 'small',
      default: 'default'
    }
  },
  setup(props, { attrs, slots }: { attrs: Record<string, unknown>; slots: Slots }) {
    const className = attrs?.class as any
    const effectClass = props.effect === 'liquid-glass' ? 'ui-liquid-glass-surface' : null
    const sizeClass = props.size === 'small' ? 'ice-tag-sm' : null
    return () => <AntTag {...attrs} class={[className, sizeClass, effectClass]} v-slots={slots} />
  }
})
