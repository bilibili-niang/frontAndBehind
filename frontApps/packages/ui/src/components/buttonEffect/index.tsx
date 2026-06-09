import './index.scss'
import { defineComponent } from 'vue'

/**
 * ButtonEffect - 渐变按钮组件
 * 简化版，移除伪元素，提升性能
 *
 * @example
 * <ButtonEffect text="点击我" />
 * <ButtonEffect text="主要按钮" type="primary" size="large" />
 * <ButtonEffect text="禁用状态" disabled />
 */

export type ButtonType = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info'
export type ButtonSize = 'small' | 'default' | 'large'
export type GradientType = 'blue' | 'purple' | 'orange' | 'green' | 'pink' | 'cyan' | 'rainbow'

export default defineComponent({
  name: 'ButtonEffect',
  props: {
    /** 按钮文本 */
    text: {
      type: String,
      default: 'Button'
    },
    /** 按钮类型，影响默认渐变配色 */
    type: {
      type: String as () => ButtonType,
      default: 'default'
    },
    /** 按钮尺寸 */
    size: {
      type: String as () => ButtonSize,
      default: 'default'
    },
    /** 渐变类型，优先级高于 type */
    gradient: {
      type: String as () => GradientType,
      default: undefined
    },
    /** 是否禁用 */
    disabled: {
      type: Boolean,
      default: false
    },
    /** 是否加载中 */
    loading: {
      type: Boolean,
      default: false
    },
    /** 是否圆角 */
    round: {
      type: Boolean,
      default: false
    },
    /** 是否块级按钮（宽度100%） */
    block: {
      type: Boolean,
      default: false
    },
    /** 自定义类名 */
    customClass: {
      type: String,
      default: ''
    }
  },
  emits: ['click'],
  setup(props, { slots, emit }) {
    /**
     * 根据 type 或 gradient 确定渐变类型
     */
    const currentGradient = (): GradientType => {
      if (props.gradient) return props.gradient
      const typeMap: Record<ButtonType, GradientType> = {
        default: 'blue',
        primary: 'blue',
        success: 'green',
        warning: 'orange',
        danger: 'pink',
        info: 'cyan'
      }
      return typeMap[props.type] || 'blue'
    }

    /**
     * 尺寸样式映射
     */
    const sizeClasses = (): string => {
      const sizeMap: Record<ButtonSize, string> = {
        small: 'button-effect--small',
        default: 'button-effect--default',
        large: 'button-effect--large'
      }
      return sizeMap[props.size] || 'button-effect--default'
    }

    /**
     * 点击事件
     */
    const onClick = (e: MouseEvent) => {
      if (props.disabled || props.loading) return
      emit('click', e)
    }

    return () => (
      <button
        class={[
          'button-effect',
          `button-effect--${currentGradient()}`,
          sizeClasses(),
          props.round ? 'button-effect--round' : '',
          props.block ? 'button-effect--block' : '',
          (props.disabled || props.loading) ? 'button-effect--disabled' : '',
          props.loading ? 'button-effect--loading' : '',
          props.customClass
        ].filter(Boolean).join(' ')}
        disabled={props.disabled || props.loading}
        onClick={onClick}
      >
        {/* 加载动画 */}
        {props.loading && (
          <span class="button-effect__spinner">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <circle
                cx="12"
                cy="12"
                r="10"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-dasharray="31.4 31.4"
              />
            </svg>
          </span>
        )}

        {/* 按钮内容 */}
        <span class="button-effect__content">
          {slots.default ? slots.default() : props.text}
        </span>
      </button>
    )
  }
})
