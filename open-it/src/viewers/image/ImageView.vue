<script setup lang="ts">
// 图片查看器（功能矩阵 image 族）：原生渲染 + 指针手势缩放平移（技术选型 §3：~100 行不引库）
// convertFileSrc 把文件路径转 asset:// 协议（WebView 直读本地文件，不经 IPC 拷贝字节）
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { convertFileSrc } from '@tauri-apps/api/core'
import type { Tab } from '@/stores/tabs'

const props = defineProps<{ tab: Tab }>()

const imgEl = ref<HTMLImageElement | null>(null)
const error = ref<string | null>(null)
const loaded = ref(false)
const natW = ref(0)
const natH = ref(0)

// 视口变换：scale 1 = 适配视口（contain）
const scale = ref(1)
const tx = ref(0)
const ty = ref(0)
const fitScale = ref(1)

const viewportEl = ref<HTMLElement | null>(null)

function src(): string {
  return convertFileSrc(props.tab.path)
}

function computeFit(): void {
  const vp = viewportEl.value
  const img = imgEl.value
  if (!vp || !img || !natW.value) return
  fitScale.value = Math.min(vp.clientWidth / natW.value, vp.clientHeight / natH.value, 1)
}

function resetView(): void {
  computeFit()
  scale.value = fitScale.value
  tx.value = 0
  ty.value = 0
}

function onImgLoad(): void {
  const img = imgEl.value
  if (!img) return
  natW.value = img.naturalWidth
  natH.value = img.naturalHeight
  loaded.value = true
  resetView()
}

function onImgError(): void {
  error.value = '图片加载失败（格式不支持或文件损坏）'
}

// ---- 指针手势：拖拽平移 + 滚轮缩放（以光标为锚点） ----
let dragging = false
let lastX = 0
let lastY = 0

function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0) return
  dragging = true
  lastX = e.clientX
  lastY = e.clientY
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent): void {
  if (!dragging) return
  tx.value += e.clientX - lastX
  ty.value += e.clientY - lastY
  lastX = e.clientX
  lastY = e.clientY
}

function onPointerUp(): void {
  dragging = false
}

function onWheel(e: WheelEvent): void {
  e.preventDefault()
  const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15
  const next = Math.min(24, Math.max(fitScale.value * 0.1, scale.value * factor))
  // 以视口中心为锚缩放（简单实现；锚点=光标需取相对坐标，收益小先不做）
  scale.value = next
}

function zoomIn(): void {
  scale.value = Math.min(24, scale.value * 1.25)
}
function zoomOut(): void {
  scale.value = Math.max(fitScale.value * 0.1, scale.value / 1.25)
}

function onResize(): void {
  if (loaded.value && scale.value === fitScale.value) resetView()
}

async function load(): Promise<void> {
  error.value = null
  loaded.value = false
  // img 的 src 由模板绑定 convertFileSrc(path)，这里只负责状态复位
}

onMounted(() => {
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
})

// 切换标签复用组件实例时重置
watch(
  () => props.tab.path,
  () => void load(),
)
</script>

<template>
  <div class="image-view">
    <div class="img-toolbar">
      <span v-if="loaded">{{ natW }}×{{ natH }} · {{ Math.round((scale / fitScale) * 100) }}%</span>
      <button class="img-btn" title="缩小" @click="zoomOut">−</button>
      <button class="img-btn" title="放大" @click="zoomIn">+</button>
      <button class="img-btn" title="适配窗口" @click="resetView">适</button>
    </div>
    <p v-if="error" class="img-error">{{ error }}</p>
    <div
      ref="viewportEl"
      class="img-viewport"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
    >
      <img
        v-if="!error"
        ref="imgEl"
        class="img-canvas"
        :src="src()"
        :style="{
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
          width: natW ? `${natW}px` : 'auto',
        }"
        draggable="false"
        @load="onImgLoad"
        @error="onImgError"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.image-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.img-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--oi-space-2, 8px);
  padding: var(--oi-space-1, 4px) var(--oi-space-4, 16px);
  border-bottom: 1px solid var(--oi-border);
  background: var(--oi-bg-raised);
  color: var(--oi-fg-muted, #888);
  font-size: 12px;
}

.img-btn {
  width: 24px;
  height: 24px;
  border: 1px solid var(--oi-border);
  border-radius: 4px;
  background: none;
  color: var(--oi-text);
  cursor: pointer;
  font-size: 12px;
  line-height: 1;

  &:hover {
    border-color: var(--oi-accent);
    color: var(--oi-accent);
  }
}

.img-error {
  margin: 0;
  padding: var(--oi-space-4, 16px);
  color: #e5484d;
  font-size: 13px;
}

.img-viewport {
  flex: 1;
  overflow: hidden;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, #3a3a3f 40%, var(--oi-bg));
  cursor: grab;
  touch-action: none;

  &:active {
    cursor: grabbing;
  }
}

.img-canvas {
  transform-origin: center center;
  transition: none;
  user-select: none;
  image-rendering: auto;
  max-width: none;
}
</style>
