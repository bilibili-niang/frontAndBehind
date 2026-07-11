import { defineComponent, ref, computed, onMounted, onBeforeUnmount, type PropType } from 'vue'
import './index.scss'

export interface MenuItem {
  key: string
  label: string
  icon?: string
  description?: string
}

export default defineComponent({
  name: 'HoverMenu',
  props: {
    /** 菜单项列表 */
    items: {
      type: Array as PropType<MenuItem[]>,
      required: true
    },
    /** 当前激活项 */
    activeKey: {
      type: String,
      default: ''
    },
    /** 触发方式 */
    trigger: {
      type: String as PropType<'hover' | 'click'>,
      default: 'hover'
    },
    /** 展开方向 */
    direction: {
      type: String as PropType<'horizontal' | 'vertical'>,
      default: 'horizontal'
    },
    /** 选择回调 */
    onSelect: {
      type: Function as PropType<(key: string) => void>,
      required: true
    }
  },
  setup(props, { slots }) {
    const isOpen = ref(false)
    const containerRef = ref<HTMLElement | null>(null)
    const activeItem = computed(() => props.items.find(item => item.key === props.activeKey))

    let closeTimer: ReturnType<typeof setTimeout> | null = null

    const openMenu = () => {
      if (closeTimer) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
      isOpen.value = true
    }

    const closeMenu = () => {
      closeTimer = setTimeout(() => {
        isOpen.value = false
      }, 150)
    }

    const handleItemClick = (key: string) => {
      props.onSelect(key)
      isOpen.value = false
    }

    const handleMouseEnter = () => {
      if (props.trigger === 'hover') {
        openMenu()
      }
    }

    const handleMouseLeave = () => {
      if (props.trigger === 'hover') {
        closeMenu()
      }
    }

    const handleClick = () => {
      if (props.trigger === 'click') {
        isOpen.value = !isOpen.value
      }
    }

    // 点击外部关闭
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.value && !containerRef.value.contains(e.target as Node)) {
        isOpen.value = false
      }
    }

    onMounted(() => {
      document.addEventListener('click', handleClickOutside)
    })

    onBeforeUnmount(() => {
      document.removeEventListener('click', handleClickOutside)
      if (closeTimer) clearTimeout(closeTimer)
    })

    return () => (
      <div
        ref={containerRef}
        class={[
          'hover-menu',
          `hover-menu--${props.direction}`,
          { 'hover-menu--open': isOpen.value }
        ]}
        onMouseenter={handleMouseEnter}
        onMouseleave={handleMouseLeave}
      >
        {/* 触发器 */}
        <div
          class="hover-menu__trigger"
          onClick={handleClick}
        >
          {slots.trigger ? (
            slots.trigger({ activeItem: activeItem.value, isOpen: isOpen.value })
          ) : (
            <span class="hover-menu__trigger-text">
              {activeItem.value?.label || '选择'}
              <span class={['hover-menu__arrow', { 'hover-menu__arrow--open': isOpen.value }]}>▾</span>
            </span>
          )}
        </div>

        {/* 展开菜单 */}
        <div class="hover-menu__dropdown">
          <div class="hover-menu__dropdown-inner">
            {props.items.map((item, index) => (
              <div
                key={item.key}
                class={[
                  'hover-menu__item',
                  { 'hover-menu__item--active': item.key === props.activeKey }
                ]}
                style={{ '--item-index': index } as any}
                onClick={() => handleItemClick(item.key)}
                onMouseenter={(e) => {
                  ;(e.currentTarget as HTMLElement).style.transform = 'translateX(-4px)'
                }}
                onMouseleave={(e) => {
                  ;(e.currentTarget as HTMLElement).style.transform = 'translateX(0)'
                }}
              >
                {item.icon && <span class="hover-menu__item-icon">{item.icon}</span>}
                <div class="hover-menu__item-content">
                  <span class="hover-menu__item-label">{item.label}</span>
                  {item.description && (
                    <span class="hover-menu__item-desc">{item.description}</span>
                  )}
                </div>
                {item.key === props.activeKey && (
                  <span class="hover-menu__item-check">✓</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }
})
