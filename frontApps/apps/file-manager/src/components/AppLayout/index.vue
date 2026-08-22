<template>
  <ConfigProvider :theme="themeConfig">
    <div class="app-layout">
      <!-- 顶部导航栏（Electron 环境） -->
      <header v-if="isElectronEnv" class="app-header">
        <div class="app-header-left">
          <!-- 标签页选择器 -->
          <ice-dropdown :trigger="['click']">
            <Button type="text" class="tab-selector-btn">
              <template #icon>
                <Icon :name="activeTabInfo?.icon || 'folder'" />
              </template>
              {{ activeTabInfo?.label }}
              <DownOutlined />
            </Button>
            <template #overlay>
              <ice-menu v-model:selectedKeys="[activeTab]" @click="handleMenuClick">
                <ice-menu-item v-for="tab in tabOptions" :key="tab.value">
                  <template #icon>
                    <Icon :name="tab.icon" />
                  </template>
                  {{ tab.label }}
                </ice-menu-item>
              </ice-menu>
            </template>
          </ice-dropdown>
        </div>
        <div class="app-header-right">
          <Button type="text" @click="toggleTheme" :title="themeStore.themeName">
            <template #icon>
              <component :is="themeIcon" />
            </template>
          </Button>
        </div>
      </header>

      <!-- 浏览器模式顶部导航栏 -->
      <nav v-else class="browser-nav-bar">
        <ice-tabs v-model:activeKey="activeTab" class="browser-tabs" @change="handleTabChange">
          <ice-tab-pane v-for="tab in tabOptions" :key="tab.value">
            <template #tab>
              <Icon :name="tab.icon" />
              {{ tab.label }}
            </template>
          </ice-tab-pane>
        </ice-tabs>
        <Button type="text" @click="toggleTheme" :title="themeStore.themeName" class="theme-toggle-btn">
          <template #icon>
            <component :is="themeIcon" />
          </template>
        </Button>
      </nav>

      <!-- 主内容区域 -->
      <main class="main-content">
        <slot></slot>
      </main>
    </div>
  </ConfigProvider>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ConfigProvider, Icon, theme } from '@pkg/ui'
import { DownOutlined, SunOutlined, MoonOutlined } from '@ant-design/icons-vue'
import { useThemeManager } from '@/composables/useThemeManager'
import { useTabManager } from '@/composables/useTabManager'

interface TabOption {
  value: string
  label: string
  icon: string
}

const props = defineProps<{
  tabOptions: TabOption[]
  isElectronEnv: boolean
}>()

const emit = defineEmits<{
  (e: 'update:activeTab', value: string): void
}>()

const activeTab = computed({
  get: () => props.tabOptions.find(t => t.value)?.value || '',
  set: (val) => emit('update:activeTab', val)
})

const { themeStore, initTheme, toggleTheme: toggle } = useThemeManager()
const { saveTab } = useTabManager()

const activeTabInfo = computed(() => {
  return props.tabOptions.find(t => t.value === activeTab.value)
})

/**
 * 运行时读取 --ice-color-primary CSS 变量
 * 避免硬编码 hex，确保主题切换时自动跟随
 */
const cssVarPrimary = ref('')

function readPrimaryColorVar() {
  if (typeof window === 'undefined') return ''
  return getComputedStyle(document.documentElement)
    .getPropertyValue('--ice-color-primary')
    .trim()
}

onMounted(() => {
  cssVarPrimary.value = readPrimaryColorVar() || '#3b82f6'
})

const themeConfig = computed(() => ({
  token: {
    colorPrimary: cssVarPrimary.value,
  },
  algorithm: themeStore.isDark ? theme.darkAlgorithm : theme.defaultAlgorithm,
}))

const themeIcon = computed(() => {
  return themeStore.isDark ? SunOutlined : MoonOutlined
})

function handleMenuClick({ key }: { key: string }) {
  activeTab.value = key
  saveTab(key)
}

function handleTabChange(key: string) {
  saveTab(key)
}

function toggleTheme() {
  toggle()
}

// 初始化主题
initTheme()
</script>

<style scoped lang="scss">
@import './index.scss';
</style>