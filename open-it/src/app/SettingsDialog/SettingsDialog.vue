<script setup lang="ts">
import { useSettingsStore } from '@/stores/settings'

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
</script>

<template>
  <div class="settings-mask" @click.self="emit('close')">
    <div class="settings-panel">
      <h2 class="panel-title">设置</h2>

      <label class="field">
        <span class="field-label">主题</span>
        <select :value="settings.theme" @change="settings.setTheme(($event.target as HTMLSelectElement).value as 'system' | 'light' | 'dark')">
          <option v-for="t in themes" :key="t.value" :value="t.value">{{ t.label }}</option>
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

      <button class="done-btn" @click="emit('close')">完成</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use './SettingsDialog.scss';
</style>
