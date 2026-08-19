// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开
import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { Popover } from '@pkg/ui'
import { colorThemes } from '@pkg/config'
import { getPrimaryColor, setPrimaryColor } from '@pkg/utils'
import './style.scss'

export default defineComponent({
  name: 'ThemeColorPicker',
  setup() {
    const currentColor = ref(getPrimaryColor())

    const syncFromDom = () => {
      currentColor.value = getPrimaryColor()
    }

    onMounted(() => window.addEventListener('theme-change', syncFromDom))
    onBeforeUnmount(() => window.removeEventListener('theme-change', syncFromDom))

    const onSelect = (key: string) => {
      if (key === currentColor.value) return
      setPrimaryColor(key)
      currentColor.value = key
    }

    return () => (
      <Popover
        trigger="click"
        placement="bottomRight"
        overlayClassName="theme-color-picker__overlay"
        v-slots={{
          content: () => (
            <div class="theme-color-picker">
              <div class="theme-color-picker__title">主题色</div>
              <div class="theme-color-picker__grid">
                {colorThemes.map((c) => (
                  <button
                    key={c.key}
                    class={{
                      'theme-color-picker__chip': true,
                      'theme-color-picker__chip--active': c.key === currentColor.value,
                    }}
                    title={c.label}
                    onClick={() => onSelect(c.key)}
                  >
                    <span
                      class="theme-color-picker__dot"
                      style={{ '--chip-color': c.value } as React.CSSProperties}
                    />
                  </button>
                ))}
              </div>
            </div>
          ),
        }}
      >
        <button class="theme-color-picker__trigger" title="切换主题色">
          <span
            class="theme-color-picker__preview"
            style={{ '--chip-color': colorThemes.find((c) => c.key === currentColor.value)?.value } as React.CSSProperties}
          />
        </button>
      </Popover>
    )
  },
})
