<script setup lang="ts">
// hex 视图（hex 交互稿 §1/§2）：复用虚拟滚动骨架，每行 16 字节；ASCII 侧栏 latin-1。
// 字节在 Rust mmap，这里只持有可见 ±1 屏（M3 切片：导航/搜索/选区留 v2，先兜住「看得见」）。
import { computed, onMounted, ref } from "vue";
import { commands } from "../../../packages/types/bindings";

const props = defineProps<{
  sessionId: number;
  size: number;
}>();

const BYTES_PER_ROW = 16;
const ROW_HEIGHT = 20;
const OVERSCAN = 30;
const FETCH_CAP = 64 * 1024;

const container = ref<HTMLElement | null>(null);
const scrollTop = ref(0);
const clientH = ref(600);
const bytesByRow = ref(new Map<number, Uint8Array>());
let requestedKey = "";
let rafPending = false;

const totalRows = computed(() => Math.ceil(props.size / BYTES_PER_ROW));
const firstVisible = computed(() => Math.floor(scrollTop.value / ROW_HEIGHT));
const visibleCount = computed(() => Math.ceil(clientH.value / ROW_HEIGHT) + 1);

function scheduleSync() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    void syncBytes();
  });
}

async function syncBytes() {
  if (!container.value) return;
  scrollTop.value = container.value.scrollTop;
  clientH.value = container.value.clientHeight;
  const startRow = Math.max(0, firstVisible.value - OVERSCAN);
  const rowCount = Math.min(totalRows.value - startRow, visibleCount.value + OVERSCAN * 2);
  if (rowCount <= 0) return;
  const key = `${props.sessionId}:${startRow}:${rowCount}`;
  if (key === requestedKey) return;
  requestedKey = key;
  const offset = startRow * BYTES_PER_ROW;
  const count = Math.min(rowCount * BYTES_PER_ROW, FETCH_CAP);
  const res = await commands.sessionHexBytes(props.sessionId, offset, count);
  if (res.status !== "ok") return;
  const map = new Map<number, Uint8Array>();
  for (const [n, b] of bytesByRow.value) {
    if (n < startRow - OVERSCAN || n > startRow + rowCount + OVERSCAN) continue;
    map.set(n, b);
  }
  const data = res.data;
  for (let i = 0; i * BYTES_PER_ROW < data.length; i++) {
    map.set(startRow + i, data.subarray(i * BYTES_PER_ROW, (i + 1) * BYTES_PER_ROW));
  }
  bytesByRow.value = map;
}

const rows = computed(() => {
  const from = firstVisible.value;
  const to = Math.min(totalRows.value, firstVisible.value + visibleCount.value);
  const out: { row: number; offset: number; bytes: Uint8Array | undefined }[] = [];
  for (let r = from; r < to; r++) {
    out.push({ row: r, offset: r * BYTES_PER_ROW, bytes: bytesByRow.value.get(r) });
  }
  return out;
});

function hexCell(b: Uint8Array, i: number): string {
  const byte = b[i];
  return byte === undefined ? "  " : byte.toString(16).padStart(2, "0").toUpperCase();
}

function asciiChar(b: Uint8Array, i: number): string {
  const byte = b[i];
  if (byte === undefined) return " ";
  return byte >= 0x20 && byte < 0x7f ? String.fromCharCode(byte) : ".";
}

onMounted(() => {
  void syncBytes();
});
</script>

<template>
  <div class="viewer">
    <div class="statusbar">
      <span>{{ size.toLocaleString() }} 字节 · 16 列</span>
    </div>
    <div ref="container" class="scroll" @scroll="scheduleSync">
      <div class="canvas" :style="{ height: `${totalRows * ROW_HEIGHT}px` }">
        <div
          v-for="row in rows"
          :key="row.row"
          class="row"
          :style="{ top: `${row.row * ROW_HEIGHT}px`, height: `${ROW_HEIGHT}px` }"
        >
          <span class="offset">{{ row.offset.toString(16).padStart(8, "0").toUpperCase() }}</span>
          <span class="cells">
            <span v-for="i in BYTES_PER_ROW" :key="i" class="cell">{{ row.bytes ? hexCell(row.bytes, i - 1) : "" }}</span>
          </span>
          <span class="ascii">{{ row.bytes ? Array.from({ length: BYTES_PER_ROW }, (_, i) => asciiChar(row.bytes!, i)).join("") : "" }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.statusbar {
  flex-shrink: 0;
  padding: var(--oi-space-1) var(--oi-space-4);
  color: var(--oi-fg-muted);
  border-bottom: 1px solid var(--oi-border);
  background: var(--oi-bg-raised);
  font-size: 12px;
}

.scroll {
  flex: 1;
  overflow: auto;
  overscroll-behavior: contain;
}

.canvas {
  position: relative;
  font-family: var(--oi-font-mono);
  font-size: var(--oi-font-size-code);
}

.row {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  white-space: pre;
  line-height: 20px;
}

.offset {
  flex-shrink: 0;
  width: 88px;
  padding-right: var(--oi-space-3);
  text-align: right;
  color: var(--oi-fg-muted);
  opacity: 0.6;
  user-select: none;
}

.cells {
  flex-shrink: 0;
  display: flex;
}

.cell {
  width: 2.4em;
  color: var(--oi-fg);
}

.ascii {
  margin-left: var(--oi-space-4);
  color: var(--oi-accent);
  opacity: 0.9;
}
</style>
