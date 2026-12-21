import { defineComponent, type Slots } from 'vue'
import { Tag as AntTag } from 'ant-design-vue'
import './style.scss'

export default defineComponent({
  name: 'UiTag',
  // color 在 render 内被拦截/改写；若保留默认 inheritAttrs，Vue 会把原始 attrs.color
  // 再自动透传给根组件 AntTag，导致 antd 仍加 ant-tag-has-color（白字）。下面已显式
  // 展开需要的 attrs，故关闭自动继承，让非法状态从源头不产生。
  inheritAttrs: false,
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
    // 必须在 render 内实时读 attrs.color：attrs 是响应式对象，解构成普通值后 isPrimary
    // 会在 setup 时冻结——来源 Tab 从「未选中(color=undefined)」切到「选中(color=primary)」
    // 时 isPrimary 仍是 false，color="primary" 被原样透传给 antd，触发 ant-tag-has-color，
    // 既拿不到 ice-tag-primary 主题色，又因 neutral 排除了 has-color 而失去中性字色，落到白字。
    // 同理 effect/size/class 也一并放入 render，避免任何 prop/attr 切换时样式冻结。
    return () => {
      const { color, ...restAttrs } = attrs as { color?: string }
      const isPrimary = color === 'primary'
      const effectClass = props.effect === 'liquid-glass' ? 'ui-liquid-glass-surface' : null
      const sizeClass = props.size === 'small' ? 'ice-tag-sm' : null
      return (
        <AntTag
          {...restAttrs}
          color={isPrimary ? undefined : color}
          class={[attrs.class as any, sizeClass, effectClass, isPrimary ? 'ice-tag-primary' : null]}
          v-slots={slots}
        />
      )
    }
  }
})
