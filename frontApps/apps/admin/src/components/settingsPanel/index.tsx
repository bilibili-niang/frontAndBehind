import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { message, ThemeSwitch } from '@pkg/ui'
import { colorThemes } from '@pkg/config'
import { applyTheme } from '@/composables/theme'
import { getPrimaryColor, setPrimaryColor } from '@pkg/utils'
import './index.scss'

export default defineComponent({
  name: 'SettingsPanel',
  setup() {
    const primaryColor = ref<string>(getPrimaryColor())
    const COLORS: { key: string, value: string, label: string }[] = colorThemes

    const isDark = ref(document.documentElement.getAttribute('theme') === 'dark')

    const onThemeToggle = (checked: boolean) => {
      const mode = checked ? 'dark' : 'light'
      applyTheme(mode)
      message.success(mode === 'dark' ? '已切换深色模式' : '已切换浅色模式')
    }

    const syncFromDom = () => {
      isDark.value = document.documentElement.getAttribute('theme') === 'dark'
    }
    onMounted(() => window.addEventListener('theme-change', syncFromDom))
    onBeforeUnmount(() => window.removeEventListener('theme-change', syncFromDom))

    const onApplyPrimary = (key: string) => {
      setPrimaryColor(key)
      primaryColor.value = key
      message.success('已切换主题主色')
    }

    return () => (
      <div class="settings-section">
        <div class="settings-title">外观</div>

        <div class="flex flex-row">
          <div class="settings-subtitle pr-3">主题模式</div>
          <div class="theme-switch-row">
            <span class="theme-switch-label">浅色</span>
            <ThemeSwitch
              size="small"
              checked={isDark.value}
              onChange={(checked: boolean) => {
                isDark.value = checked
                onThemeToggle(checked)
              }}
            />
            <span class="theme-switch-label">深色</span>
          </div>
        </div>

        <div class="settings-subtitle">主题主色</div>
        <div class="color-grid">
          {COLORS.map(c => (
            <div
              key={c.key}
              class={{ 'color-chip': true, active: primaryColor.value === c.key }}
              style={{ '--chip-bg': c.value } as any}
              title={c.label}
              onClick={() => onApplyPrimary(c.key)}
            />
          ))}
        </div>

        <div class="settings-subtitle">预览</div>
        <div class="text-demo">
          <span class="primary-pill">主色</span>
          <span class="text-base">主文字</span>
          <span class="text-secondary">次要文字</span>
          <span class="text-tertiary">三级文字</span>
          <span class="text-disabled">禁用文字</span>
        </div>
        <div class="palette-grid">
          {Array.from({ length: 10 }, (_, i) => i + 1).map(i => (
            <div
              key={i}
              class="palette-swatch"
              style={{ '--palette-bg': `var(--ice-color-${i})` } as any}
            />
          ))}
        </div>
      </div>
    )
  }
})
