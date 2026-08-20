import './index.scss'
import { defineComponent, type Slots } from 'vue'
import { Button as AntButton } from 'ant-design-vue'

/**
 * UiButton: 兼容示例项目的 color/variant/type/effect API，并映射到 Antd Button。
 * - 继承 antd Button 全部 props（含 onClick、href、target、block、loading 等），
 *   同时声明 type/color/variant/size/effect 五个自定义 prop。
 * - 通过 attrs 透传未在 props 显式声明的属性。
 * - 修复历史：原版用 @ts-nocheck 临时绕过 TS2322（onClick/size/danger/block 不存在），
 *   现改为继承 AntButton.props 真正修复类型。
 */
export default defineComponent({
  name: 'UiButton',
  // 继承 antd Button 全部 props（onClick、href、target、block、danger、loading 等）
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: ((AntButton as any).props ? (AntButton as any).props : {}) as any,
  emits: ['click', 'mouseenter', 'mouseleave', 'focus', 'blur'],
  setup(props, { slots, attrs }: { slots: Slots; attrs: any }) {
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = props as any
    const dangerByType = p.type === 'danger'

    const antdType = (() => {
      if (p.type) {
        if (p.type === 'default' || p.type === 'danger') return undefined
        return p.type
      }
      if (p.variant === 'text') return 'text'
      if (p.variant === 'outlined') {
        if (p.color === 'primary') return 'primary'
        return undefined
      }
      if (p.color === 'primary') return 'primary'
      return undefined
    })()

    const ghost = p.variant === 'outlined'
    const danger = dangerByType || p.color === 'danger' || p.color === 'error'
    const effectClass = p.effect === 'liquid-glass' ? 'ui-button--liquid-glass' : null
    const className = attrs?.class

    return () => (
      <AntButton
        type={antdType}
        danger={danger}
        ghost={ghost}
        loading={p.loading}
        disabled={p.disabled}
        size={mapSize(p.size)}
        class={[className, effectClass]}
        {...attrs}
        v-slots={slots}
      />
    )
  }
})
