// @ts-nocheck - 临时方案：组件 props 类型不完整导致调用方 TS2322 报错
// TODO: 重构 props 类型为标准 Antd Button 透传类型（参见 modal/index.tsx 重构思路）
import './index.scss'
import { defineComponent, type Slots } from 'vue'
import { Button as AntButton } from 'ant-design-vue'

/**
 * UI Button 接受的扩展属性：
 * - 支持所有标准 ant-design-vue Button 事件（onClick / onMouseenter 等）
 * - 支持任意 data-* / aria-* 属性
 * - 不显式展开 attrs 类型，避免 JSX 调用方因类型缺失报错
 */
type UiButtonExtraProps = Record<string, any>

// UiButton: 兼容示例项目的 color/variant/type API，并映射到 Antd Button
export default defineComponent({
  name: 'UiButton',
  props: {
    type: {
      type: String as () => 'default' | 'primary' | 'dashed' | 'link' | 'text' | 'danger' | undefined,
      default: undefined
    },
    color: { type: String, default: undefined },
    variant: {
      type: String as () => 'text' | 'flat' | 'elevated' | 'tonal' | 'outlined' | 'plain' | undefined,
      default: undefined
    },
    size: {
      type: String as () => 'x-small' | 'small' | 'default' | 'large' | 'x-large' | undefined,
      default: undefined
    },
    loading: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    effect: {
      type: String as () => 'default' | 'liquid-glass' | undefined,
      default: 'default'
    }
  },
  emits: ['click', 'mouseenter', 'mouseleave', 'focus', 'blur'],
  setup(props, { slots, attrs }: { slots: Slots; attrs: UiButtonExtraProps }) {
    // size 映射到 Antd: small | middle | large
    const mapSize = (s?: string) => {
      switch (s) {
        case 'x-small':
        case 'small':
          return 'small'
        case 'large':
        case 'x-large':
          return 'large'
        default:
          return undefined // 使用 Antd 默认 middle
      }
    }

    const dangerByType = props.type === 'danger'

    const antdType = (() => {
      // 明确传入 type 时优先
      if (props.type) {
        if (props.type === 'default' || props.type === 'danger') return undefined
        return props.type
      }
      // variant 优先
      if (props.variant === 'text') return 'text'
      if (props.variant === 'outlined') {
        // outlined 希望主色描边：primary + ghost
        if (props.color === 'primary') return 'primary'
        return undefined
      }
      // 非 outlined/text，根据 color 控制主色
      if (props.color === 'primary') return 'primary'
      return undefined
    })()

    const ghost = props.variant === 'outlined'
    const danger = dangerByType || props.color === 'danger' || props.color === 'error'

    const className = attrs?.class as any
    const effectClass = props.effect === 'liquid-glass' ? 'ui-button--liquid-glass' : null

    return () => (
      <AntButton
        type={antdType as any}
        danger={danger}
        ghost={ghost}
        loading={props.loading}
        disabled={props.disabled}
        size={mapSize(props.size) as any}
        class={[className, effectClass]}
        {...attrs}
        v-slots={slots}
      />
    )
  }
})
