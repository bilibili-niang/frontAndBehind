<script setup lang="ts">
import { computed, ref } from 'vue'
import { useHistoryStore } from '@/stores/history'
import { openFilePath, openViaDialog } from '@/composables/useFileOpen'
import { formatFileSize, formatLastOpened, dirNameOf } from '@/utils/format'
import type { TypeFamily } from '@/viewers/registry'

const history = useHistoryStore()

const keyword = ref('')
const family = ref<TypeFamily | 'all'>('all')

const FAMILIES: { value: TypeFamily | 'all'; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'code', label: '代码/文本' },
  { value: 'doc', label: '文档' },
  { value: 'sheet', label: '表格' },
  { value: 'image', label: '图片' },
  { value: 'media', label: '媒体' },
  { value: 'other', label: '其他' },
]

const list = computed(() => history.filter(family.value, keyword.value))

function open(path: string): void {
  void openFilePath(path)
}

function reveal(path: string): void {
  void import('@tauri-apps/plugin-opener').then((m) => m.revealItemInDir(path))
}
</script>

<template>
  <div class="home">
    <section class="hero">
      <h1 class="hero-title">把任何文件扔进来</h1>
      <p class="hero-sub">3 秒查看器 · 双击即开 · 大文件不卡 · 只读不动你的文件</p>
      <button class="pick-btn" @click="openViaDialog()">选择文件打开</button>
    </section>

    <section v-if="history.entries.length" class="mru">
      <header class="mru-head">
        <h2 class="mru-title">最近打开</h2>
        <div class="mru-tools">
          <div class="family-tabs">
            <button
              v-for="f in FAMILIES"
              :key="f.value"
              class="family-tab"
              :class="{ active: family === f.value }"
              @click="family = f.value"
            >
              {{ f.label }}
            </button>
          </div>
          <input v-model="keyword" class="search" type="text" placeholder="搜索历史…" />
          <button class="ghost-btn danger" title="清空历史" @click="history.clear()">清空</button>
        </div>
      </header>

      <ul class="mru-list">
        <li
          v-for="entry in list"
          :key="entry.path"
          class="mru-item"
          :class="{ missing: entry.missing }"
          @click="open(entry.path)"
        >
          <div class="item-main">
            <span class="item-name">
              <svg v-if="entry.pinned" class="pin-mark" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16,12V4H17V2H7V4H8V12L6,14V16H11V22H13V16H18V14L16,12Z" />
              </svg>
              {{ entry.name }}
            </span>
            <span class="item-dir">{{ dirNameOf(entry.path) }}</span>
          </div>
          <div class="item-side">
            <div class="item-meta">
              <span>{{ formatFileSize(entry.size) }}</span>
              <span>{{ formatLastOpened(entry.lastOpenedAt) }}</span>
              <span>{{ entry.openCount }} 次</span>
            </div>
            <div class="item-actions">
              <button class="ghost-btn" title="固定" @click.stop="history.togglePin(entry.path)">
                {{ entry.pinned ? '已固定' : '固定' }}
              </button>
              <button class="ghost-btn" title="在文件夹中显示" @click.stop="reveal(entry.path)">所在目录</button>
              <button class="ghost-btn danger" title="从历史移除" @click.stop="history.remove(entry.path)">移除</button>
            </div>
          </div>
        </li>
      </ul>
      <p v-if="!list.length" class="mru-empty">没有匹配的历史记录</p>
    </section>
  </div>
</template>

<style scoped lang="scss">
@use './HomeView.scss';
</style>
