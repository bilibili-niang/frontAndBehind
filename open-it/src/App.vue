<script setup lang="ts">
// 壳（M1 切片）：标题栏 + 打开入口 + 文本视图舞台。
// 标签系统、首页 MRU 属下一批；本切片专注「打开 → 秒开 → 滚动」主链路。
import { computed, ref } from "vue";
import { open } from "@tauri-apps/plugin-dialog";
import { commands, type SessionOpenInfo } from "../packages/types/bindings";
import VirtualText from "./viewers/text/VirtualText.vue";
import HexView from "./viewers/hex/HexView.vue";

const session = ref<SessionOpenInfo | null>(null);
const sessionPath = ref("");
const opening = ref(false);
const openError = ref("");
const openMs = ref(0);
// 视图模式：binary 自动 hex；text 会话可手动切 hex 看字节（E-01 顶栏动作的 v1 形态）
const viewerMode = ref<"auto" | "hex">("auto");

const showHex = computed(
  () => viewerMode.value === "hex" || session.value?.is_binary === true,
);

function humanSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function openFile() {
  if (opening.value) return;
  opening.value = true;
  openError.value = "";
  const picked = await open({ multiple: false });
  if (typeof picked !== "string") {
    opening.value = false;
    return;
  }
  const started = performance.now();
  const result = await commands.sessionOpen(picked);
  opening.value = false;
  if (result.status !== "ok") {
    openError.value = result.error;
    return;
  }
  openMs.value = Math.round(performance.now() - started);
  sessionPath.value = picked;
  viewerMode.value = "auto";
  session.value = result.data;
}

// 编码切换重开（PRD §3.6）：UTF-8 ⇄ GBK，关旧会话开新会话
const switching = ref(false);

async function switchEncoding() {
  if (!session.value || switching.value) return;
  switching.value = true;
  const next =
    session.value.encoding === "utf8" ? "gbk" : ("utf8" as const);
  const result = await commands.sessionReopen(session.value.session_id, sessionPath.value, next);
  switching.value = false;
  if (result.status !== "ok") {
    openError.value = result.error;
    return;
  }
  session.value = result.data;
}
</script>

<template>
  <div class="shell">
    <header class="titlebar" data-tauri-drag-region>
      <span class="brand">Open It</span>
      <button v-if="session" class="openBtn" @click="openFile">打开文件</button>
    </header>
    <main class="stage">
      <HexView
        v-if="session && showHex"
        :key="`hex-${session.session_id}`"
        :session-id="session.session_id"
        :size="session.size"
      />
      <VirtualText
        v-else-if="session"
        :key="session.session_id"
        :session-id="session.session_id"
        :path="sessionPath"
        :initial-lines="session.first_lines"
        :indexed-lines="0"
        :indexed-done="false"
      />
      <div v-else class="empty">
        <p class="slogan">任何文件的 3 秒查看器</p>
        <button class="openBtn big" :disabled="opening" @click="openFile">
          {{ opening ? "打开中…" : "打开文件" }}
        </button>
        <p v-if="openError" class="error">{{ openError }}</p>
      </div>
    </main>
    <footer v-if="session" class="statusbar">
      <button v-if="!session.is_binary" class="encBtn" :disabled="switching" @click="switchEncoding">
        {{ switching ? "切换中…" : `${session.encoding.toUpperCase()} ⇄` }}
      </button>
      <button class="encBtn" @click="viewerMode = showHex ? 'auto' : 'hex'">
        {{ showHex ? "文本视图" : "hex 视图" }}
      </button>
      <span>{{ humanSize(session.size) }}</span>
      <span v-if="session.is_binary" class="imperfect">二进制文件 · 已按 hex 打开</span>
      <span>打开 {{ openMs }} ms（含 IPC）</span>
      <span v-if="session.imperfect > 0" class="imperfect">
        编码不完整：首屏 {{ session.imperfect }} 处无法解码 · 点左侧切换编码重开
      </span>
    </footer>
  </div>
</template>

<style scoped>
.shell {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--oi-bg);
  color: var(--oi-fg);
  font-family: var(--oi-font-ui);
  font-size: var(--oi-font-size-ui);
}

.titlebar {
  flex-shrink: 0;
  height: 36px;
  display: flex;
  align-items: center;
  gap: var(--oi-space-3);
  padding: 0 var(--oi-space-4);
  background: var(--oi-titlebar);
  border-bottom: 1px solid var(--oi-border);
  user-select: none;
}

.brand {
  font-weight: 600;
  margin-right: auto;
}

.stage {
  flex: 1;
  min-height: 0;
  display: flex;
}

.empty {
  flex: 1;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: var(--oi-space-4);
}

.slogan {
  color: var(--oi-fg-muted);
  font-size: 15px;
}

.openBtn {
  border: 1px solid var(--oi-border);
  border-radius: 6px;
  background: var(--oi-accent);
  color: #fff;
  padding: 4px 12px;
  cursor: pointer;
  transition: background var(--oi-motion-fast);
}

.openBtn:hover {
  background: var(--oi-accent-hover);
}

.openBtn:active {
  background: var(--oi-accent-active);
}

.openBtn.big {
  padding: 8px 24px;
  font-size: 14px;
}

.error {
  color: #e5484d;
}

.statusbar {
  flex-shrink: 0;
  display: flex;
  gap: var(--oi-space-4);
  align-items: center;
  padding: var(--oi-space-1) var(--oi-space-4);
  border-top: 1px solid var(--oi-border);
  background: var(--oi-bg-raised);
  color: var(--oi-fg-muted);
  font-size: 12px;
}

.encBtn {
  border: 1px solid var(--oi-border);
  border-radius: 4px;
  background: none;
  color: var(--oi-fg-muted);
  cursor: pointer;
  font-size: 12px;
  padding: 1px 8px;
}

.encBtn:hover {
  color: var(--oi-fg);
  border-color: var(--oi-accent);
}

.imperfect {
  color: #f5a623;
}
</style>
