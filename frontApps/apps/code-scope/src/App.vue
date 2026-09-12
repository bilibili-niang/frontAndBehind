<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Button, Empty } from '@pkg/ui'

// 阶段 0 空壳自检页：preload 桥 + IPC 白名单通路 + @pkg/ui 渲染三合一验证
const pong = ref<boolean | null>(null)
const version = ref('')

onMounted(async () => {
  const bridge = window.codeScope
  if (!bridge) return
  const res = await bridge.ping()
  pong.value = res.pong
  version.value = res.version
})
</script>

<template>
  <main class="cs-shell">
    <h1>CodeScope</h1>
    <p class="cs-shell__desc">阶段 0 空壳 —— 引擎与工作台自后续阶段接入</p>
    <Empty :description="pong ? 'IPC 通路正常' : 'IPC 未连接'">
      <Button type="primary" data-testid="ping-ok">v{{ version || '0.0.0' }}</Button>
    </Empty>
  </main>
</template>

<style lang="scss">
// 空壳占位样式；正式样式体系（--cs-* 令牌）随全局界面规范在阶段 2 落地
.cs-shell {
  display: grid;
  place-content: center;
  min-height: 100vh;
  text-align: center;
  gap: calc(var(--spacing) * 2);

  h1 {
    margin: 0;
    font-size: 2rem;
    letter-spacing: 0.08em;
  }

  &__desc {
    margin: 0;
    color: var(--color-text-tertiary);
  }
}
</style>
