import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Popover } from '@pkg/ui'
import { colorThemes } from '@pkg/config'
import { getPrimaryColor, setPrimaryColor } from '@pkg/utils'
import './style.scss'

export default defineComponent({
  name: 'ThemeColorPicker',
  setup() {
    const { t } = useI18n()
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
              <div class="theme-color-picker__title">{t('common.themeToggle.colorTitle')}</div>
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
                    {/* 静态色板：颜色迁 style.scss 的 per-key 类，不走行内样式 */}
                    <span class={['theme-color-picker__dot', `theme-color-picker__dot--${c.key}`]} />
                  </button>
                ))}
              </div>
            </div>
          ),
        }}
      >
        <button class="theme-color-picker__trigger" title={t('common.themeToggle.switchColor')}>
          {/* 当前色是运行时动态值：CSS 变量注入，规则本体在 style.scss */}
          <span
            class="theme-color-picker__preview"
            style={{ '--theme-color-picker-current': colorThemes.find((c) => c.key === currentColor.value)?.value }}
          />
        </button>
      </Popover>
    )
  },
})
