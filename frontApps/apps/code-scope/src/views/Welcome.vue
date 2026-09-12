<script setup lang="ts">
/**
 * P1 欢迎页（F2 §4.1）：品牌区 + 主操作（打开目录）+ 隐私行。
 * 最近项目列表与三步引导属 M2（E3/F2），阶段 2 落主流程。
 */
import { computed, ref } from 'vue'
import { useProjectStore } from '../stores/project'

const store = useProjectStore()
const opening = ref(false)

const appVersion = computed(() => window.codeScope ? '' : '')

async function openDirectory(): Promise<void> {
  const bridge = window.codeScope
  if (!bridge || opening.value) return
  opening.value = true
  try {
    const res = await bridge.project.selectDirectory()
    if (res.opened && res.path) await store.openProject(res.path)
  } finally {
    opening.value = false
  }
}

void appVersion.value
</script>

<template>
  <main class="welcome">
    <section class="welcome__brand">
      <h1>CodeScope</h1>
      <p class="welcome__tagline">看清 JS/TS 项目的死代码与依赖关系</p>
    </section>

    <section class="welcome__actions">
      <button class="welcome__primary" :disabled="opening" @click="openDirectory">
        {{ opening ? '选择目录…' : '打开项目目录' }}
      </button>
    </section>

    <footer class="welcome__privacy">
      <span>纯本地运行，代码不出本机</span>
    </footer>
  </main>
</template>

<style lang="scss" scoped>
.welcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: calc(var(--spacing) * 6);
  min-height: 100vh;

  &__brand {
    text-align: center;

    h1 {
      margin: 0;
      font-size: 2.25rem;
      letter-spacing: 0.08em;
    }
  }

  &__tagline {
    margin: calc(var(--spacing) * 1) 0 0;
    color: var(--color-text-tertiary);
  }

  &__primary {
    padding: 0 calc(var(--spacing) * 5);
    height: 40px;
    font-size: 1rem;
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-primary, #4b5bd6);
    color: #fff;
    cursor: pointer;

    &:disabled {
      opacity: 0.6;
      cursor: default;
    }
  }

  &__privacy {
    position: fixed;
    bottom: calc(var(--spacing) * 4);
    color: var(--color-text-tertiary);
    font-size: var(--text-sm, 0.875rem);
  }
}
</style>
