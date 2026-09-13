<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { ConfigProvider } from '@pkg/ui'
import Welcome from './views/Welcome.vue'
import Workspace from './views/Workspace.vue'
import { useProjectStore } from './stores/project'
import { useViewStateStore } from './stores/viewState'
// 全局令牌与 ice- 前缀基础样式（admin 同款接入姿势，技术调查 §3.2）
import '@pkg/styles'

const store = useProjectStore()
const { hasProject } = storeToRefs(store)
// F5 viewState：启动加载持久化的视图状态（activeView 跨会话恢复）
void useViewStateStore().load()
</script>

<template>
  <ConfigProvider prefix-cls="ice-">
    <Welcome v-if="!hasProject" />
    <Workspace v-else />
  </ConfigProvider>
</template>
