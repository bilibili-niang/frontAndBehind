<template>
  <ConfigProvider :theme="themeConfig">
    <div class="app-layout">
      <!-- 顶部导航栏（Electron 环境） -->
      <header v-if="isElectronEnv" class="app-header">
        <div class="app-header__left">
          <!-- 标签页选择器 -->
          <a-dropdown :trigger="['click']">
            <Button type="text" class="tab-selector-btn">
              <template #icon>
                <Icon :name="activeTabInfo?.icon || 'folder'" />
              </template>
              {{ activeTabInfo?.label }}
              <DownOutlined />
            </Button>
            <template #overlay>
              <a-menu v-model:selectedKeys="[activeTab]" @click="handleMenuClick">
                <a-menu-item v-for="tab in tabOptions" :key="tab.value">
                  <template #icon>
                    <Icon :name="tab.icon" />
                  </template>
                  {{ tab.label }}
                </a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
        </div>
        <div class="app-header__right">
          <Button type="text" @click="toggleTheme" :title="themeStore.themeName">
            <template #icon>
              <component :is="themeIcon" />
            </template>
          </Button>
        </div>
      </header>

      <!-- 浏览器模式顶部导航栏 -->
      <nav v-else class="browser-nav-bar">
        <a-tabs v-model:activeKey="activeTab" class="browser-tabs" @change="handleTabChange">
          <a-tab-pane v-for="tab in tabOptions" :key="tab.value">
            <template #tab>
              <Icon :name="tab.icon" />
              {{ tab.label }}
            </template>
          </a-tab-pane>
        </a-tabs>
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
import { computed } from 'vue'
import { ConfigProvider, Icon } from '@pkg/ui'
import { theme } from 'ant-design-vue'
import { DownOutlined, SunOutlined, MoonOutlined } from '@ant-design/icons-vue'
import { Icon } from '@pkg/ui'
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

const themeConfig = computed(() => ({
  token: {
    colorPrimary: '#1976d2',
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
