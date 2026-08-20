import { defineComponent } from 'vue'
import { Select as AntSelect, type SelectProps } from 'ant-design-vue'
import './style.scss'

/**
 * UiSelect: 继承 antd Select 全部 props（placeholder、options、mode、showSearch、filterOption 等），
 * 自定义 popupClassName/dropdownClassName，其他属性通过 attrs 透传。
 * 修复历史：原版 props 仅 2 个，导致 placeholder/options/mode 等使用时报 TS2322，现继承 AntSelect.props。
 */
export default defineComponent({
  name: 'UiSelect',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: ((AntSelect as any).props ? (AntSelect as any).props : {}) as any,
  setup(props, { attrs, slots }: { attrs: any; slots: any }) {
    const p = props as any
    const className = attrs?.class
    const popupClass = [p.popupClassName, p.dropdownClassName, 'ui-liquid-glass-popup'].filter(Boolean).join(' ')
    return () => (
      <AntSelect
        class={[className, 'ui-liquid-glass-surface']}
        popupClassName={popupClass}
        {...p}
        {...attrs}
        v-slots={slots}
      />
    )
  }
})

export { type SelectProps }
