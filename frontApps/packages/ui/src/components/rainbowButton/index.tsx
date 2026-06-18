import './index.scss'
import { defineComponent } from 'vue'

/**
 * RainbowButton - 简化版渐变按钮
 * 移除鼠标追踪和光晕效果，提升性能
 */
export default defineComponent({
  name: 'RainbowButton',
  props: {
    loading: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    /** 原生 button type: 'button' | 'submit' | 'reset' */
    htmlType: { type: String as () => 'button' | 'submit' | 'reset', default: 'button' }
  },
  emits: ['click'],
  setup(props, { slots, emit }) {
    const onClick = (e: MouseEvent) => {
      if (props.disabled || props.loading) return
      emit('click', e)
    }

    return () => (
      <button
        class={[
          'rainbow-btn',
          props.loading && 'is-loading',
          props.disabled && 'is-disabled'
        ].filter(Boolean).join(' ')}
        type={props.htmlType}
        disabled={props.disabled || props.loading}
        onClick={onClick}
      >
        {props.loading && (
          <span class="rainbow-btn__spinner">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="31.4 31.4" />
            </svg>
          </span>
        )}
        <span class="rainbow-btn__text">{slots.default?.()}</span>
      </button>
    )
  }
})
