<script setup lang="ts">
import { useSettingsStore } from '@/stores/settings'
import { bestForegroundOn } from '@/utils/contrast'
import { computed } from 'vue'

const emit = defineEmits<{ close: [] }>()
const settings = useSettingsStore()

const themes = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
] as const

const parsers = [
  { value: 'markdown-it', label: 'markdown-it（默认）' },
  { value: 'marked', label: 'marked（轻快）' },
] as const

// 主题色板（主题文档 §3.2：8 预设；单色明暗共用，文字色由对比度护栏自动选）
const ACCENTS = [
  { hex: '#4c62f5', name: '蓝紫' },
  { hex: '#2f8fdd', name: '天蓝' },
  { hex: '#1fa3a0', name: '青绿' },
  { hex: '#3a9e4d', name: '翠绿' },
  { hex: '#c28a1d', name: '琥珀' },
  { hex: '#d1701f', name: '橙' },
  { hex: '#cc4b7a', name: '玫红' },
  { hex: '#6b7280', name: '石墨' },
] as const

const fonts = [
  { value: 'jetbrains', label: 'JetBrains Mono（内置）' },
  { value: 'system', label: '系统等宽字体' },
] as const

const codeThemes = {
  dark: [
    { id: 'dark-plus', name: 'Dark+（内置）' },
    { id: 'one-dark-pro', name: 'One Dark Pro' },
    { id: 'github-dark', name: 'GitHub Dark' },
    { id: 'tokyo-night', name: 'Tokyo Night' },
  ],
  light: [
    { id: 'light-plus', name: 'Light+（内置）' },
    { id: 'one-light', name: 'One Light' },
    { id: 'github-light', name: 'GitHub Light' },
    { id: 'solarized-light', name: 'Solarized Light' },
  ],
} as const

const motions = [
  { value: 'system', label: '跟随系统减弱偏好' },
  { value: 'full', label: '总是完整动效' },
  { value: 'reduced', label: '总是减弱' },
] as const

// 清空历史：双击确认式（设置页文档 §1 历史组，不用模态）
import { ref } from 'vue'
import { useHistoryStore } from '@/stores/history'

const history = useHistoryStore()

const accentWarning = computed(() =>
  settings.accent && !bestForegroundOn(settings.accent).passesAA
    ? '该颜色上的文字对比度不足 3:1，已自动切换文字色'
    : null,
)
const clearArmed = ref(false)
let clearTimer: number | undefined

function onClearHistory(): void {
  if (!clearArmed.value) {
    clearArmed.value = true
    clearTimer = window.setTimeout(() => (clearArmed.value = false), 3000)
    return
  }
  window.clearTimeout(clearTimer)
  clearArmed.value = false
  void history.clear()
}
</script>

<template>
  <div class="settings-mask" @click.self="emit('close')">
    <div class="settings-panel">
      <h2 class="panel-title">设置</h2>

      <label class="field row">
        <input
          type="checkbox"
          :checked="settings.restoreSession"
          @change="settings.setRestoreSession(($event.target as HTMLInputElement).checked)"
        />
        <span>启动时恢复上次打开的标签</span>
      </label>

      <label class="field">
        <span class="field-label">主题</span>
        <select :value="settings.theme" @change="settings.setTheme(($event.target as HTMLSelectElement).value as 'system' | 'light' | 'dark')">
          <option v-for="t in themes" :key="t.value" :value="t.value">{{ t.label }}</option>
        </select>
      </label>

      <div class="field">
        <span class="field-label">主题色{{ accentWarning ? '（已自动切换文字色）' : '' }}</span>
        <div class="accent-row">
          <button
            v-for="a in ACCENTS"
            :key="a.hex"
            class="accent-swatch"
            :class="{ active: settings.accent === a.hex }"
            :title="a.name"
            :style="{ background: a.hex }"
            @click="settings.setAccent(a.hex)"
          />
          <input
            type="color"
            class="accent-picker"
            :value="settings.accent ?? '#4c62f5'"
            title="自定义取色"
            @input="settings.setAccent(($event.target as HTMLInputElement).value)"
          />
          <button v-if="settings.accent" class="accent-reset" @click="settings.setAccent(null)">
            恢复默认
          </button>
        </div>
        <p v-if="accentWarning" class="accent-warning">{{ accentWarning }}</p>
      </div>

      <label class="field">
        <span class="field-label">界面缩放 <b>{{ settings.zoom }}%</b>（Ctrl+= / Ctrl+- / Ctrl+0）</span>
        <input
          type="range"
          min="25"
          max="200"
          step="5"
          :value="settings.zoom"
          @input="settings.setZoom(Number(($event.target as HTMLInputElement).value))"
        />
      </label>

      <label class="field">
        <span class="field-label">等宽字体</span>
        <select
          :value="settings.fontFamily"
          @change="settings.setFontFamily(($event.target as HTMLSelectElement).value as 'jetbrains' | 'system')"
        >
          <option v-for="f in fonts" :key="f.value" :value="f.value">{{ f.label }}</option>
        </select>
      </label>

      <label class="field row">
        <input
          type="checkbox"
          :checked="settings.ligatures"
          @change="settings.toggleLigatures()"
        />
        <span>代码连字</span>
      </label>

      <label class="field">
        <span class="field-label">代码主题（深色模式）</span>
        <select
          :value="settings.codeThemeDark"
          @change="settings.setCodeTheme('dark', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="t in codeThemes.dark" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
      </label>

      <label class="field">
        <span class="field-label">代码主题（浅色模式）</span>
        <select
          :value="settings.codeThemeLight"
          @change="settings.setCodeTheme('light', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="t in codeThemes.light" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
      </label>

      <label class="field">
        <span class="field-label">动效</span>
        <select
          :value="settings.motion"
          @change="settings.setMotion(($event.target as HTMLSelectElement).value as 'system' | 'full' | 'reduced')"
        >
          <option v-for="m in motions" :key="m.value" :value="m.value">{{ m.label }}</option>
        </select>
      </label>

      <label class="field">
        <span class="field-label">代码字号 <b>{{ settings.fontSize }}px</b></span>
        <input
          type="range"
          min="10"
          max="28"
          :value="settings.fontSize"
          @input="settings.setFontSize(Number(($event.target as HTMLInputElement).value))"
        />
      </label>

      <label class="field row">
        <input
          type="checkbox"
          :checked="settings.lineWrap"
          @change="settings.toggleLineWrap()"
        />
        <span>自动换行</span>
      </label>

      <label class="field">
        <span class="field-label">Markdown 解析器（即选即效）</span>
        <select
          :value="settings.markdownParser"
          @change="settings.setMarkdownParser(($event.target as HTMLSelectElement).value as 'markdown-it' | 'marked')"
        >
          <option v-for="p in parsers" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select>
      </label>

      <div class="field row danger-row">
        <button
          class="clear-btn"
          :class="{ armed: clearArmed }"
          @click="onClearHistory"
        >
          {{ clearArmed ? '再点一次确认清空全部历史' : '清空浏览历史' }}
        </button>
      </div>

      <button class="done-btn" @click="emit('close')">完成</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use './SettingsDialog.scss';
</style>
