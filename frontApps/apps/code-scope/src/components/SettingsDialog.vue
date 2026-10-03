<script setup lang="ts">
/**
 * E4 设置中心：P3 弹层五页签（通用/分析选项/外观/诊断/隐私与更新）。
 * 全部即时保存（无保存按钮，走 config settings scope）；需重扫项行尾橙 Tag。
 */
import { computed, onMounted, ref } from 'vue'

const emit = defineEmits<{ (e: 'close'): void; (e: 'rescanNeeded'): void }>()

const TABS = [
  { key: 'general', name: '通用' },
  { key: 'analyze', name: '分析选项' },
  { key: 'appearance', name: '外观' },
  { key: 'diagnostics', name: '诊断' },
  { key: 'privacy', name: '隐私与更新' },
] as const

const activeTab = ref<string>('general')
const settings = ref<Record<string, unknown>>({})
const updateInfo = ref<UpdateCheckPayload | null>(null)
const checking = ref(false)
const wiping = ref(false)
const wipeConfirm = ref('')
const privacy = ref<PrivacyInfoPayload | null>(null)
const resettingGuide = ref(false)
const resettingSample = ref(false)
const recentLogs = ref<string[]>([])
const logLevel = ref('info')
const netCheck = ref<{ outbound: string; note: string } | null>(null)

/** 需重扫的设置键（变更后行尾橙 Tag，扫描后清除提示） */
const RESCAN_KEYS = new Set(['respectGitignore', 'customExcludeGlobs', 'customIncludeGlobs', 'concurrency'])
const dirtyRescan = ref<Set<string>>(new Set())

onMounted(async () => {
  const res = await window.codeScope?.config.get({ scope: 'settings' })
  settings.value = res?.values ?? {}
  privacy.value = (await window.codeScope?.privacy.info()) ?? null
  const logs = await window.codeScope?.diag.queryLogs()
  if (logs) {
    recentLogs.value = (logs.lines as Record<string, unknown>[])
      .slice(-50)
      .map((l) => `${String(l.ts ?? '').slice(11, 19)} [${String(l.level ?? 'info').toUpperCase()}] ${String(l.source ?? '')}: ${String(l.msg ?? '')}`)
  }
  logLevel.value = (settings.value.logLevel as string) ?? 'info'
  void runNetCheck()
})

async function runNetCheck(): Promise<void> {
  netCheck.value = (await window.codeScope?.privacy.netCheck()) ?? null
}

async function save(key: string, value: unknown): Promise<void> {
  settings.value = { ...settings.value, [key]: value }
  await window.codeScope?.config.set({ scope: 'settings', patch: { [key]: value } })
  if (RESCAN_KEYS.has(key)) {
    dirtyRescan.value = new Set([...dirtyRescan.value, key])
    emit('rescanNeeded')
  }
}

async function checkUpdate(): Promise<void> {
  checking.value = true
  try {
    updateInfo.value = (await window.codeScope?.update.check()) ?? null
  } finally {
    checking.value = false
  }
}

/** F1 §4：跳过此版本——同版本不再提示，更新到更新版本后恢复 */
async function skipThisVersion(): Promise<void> {
  const latest = updateInfo.value?.latestVersion
  if (!latest) return
  await window.codeScope?.update.config({ skipVersion: latest })
  updateInfo.value = null
}

async function openDataDir(): Promise<void> {
  if (privacy.value) await window.codeScope?.system.openPath(privacy.value.dataDir)
}

async function exportDiag(): Promise<void> {
  await window.codeScope?.diag.export()
}

async function changeLogLevel(level: string): Promise<void> {
  logLevel.value = level
  await window.codeScope?.log.setLevel({ level })
}

async function wipeAll(): Promise<void> {
  if (wipeConfirm.value !== 'DELETE') return
  wiping.value = true
  try {
    await window.codeScope?.privacy.wipe({ confirm: 'DELETE' })
    wipeConfirm.value = ''
  } finally {
    wiping.value = false
  }
}

async function openExternal(url: string): Promise<void> {
  await window.codeScope?.system.openExternal(url)
}

async function resetGuide(): Promise<void> {
  resettingGuide.value = true
  try {
    await window.codeScope?.guide.set({ guided: false })
  } finally {
    resettingGuide.value = false
  }
}

async function resetSample(): Promise<void> {
  resettingSample.value = true
  try {
    await window.codeScope?.sample.reset()
  } finally {
    resettingSample.value = false
  }
}

const themeValue = computed(() => (settings.value.theme as string) ?? 'system')
const editorFontSize = computed(() => (settings.value.editorFontSize as number) ?? 12.5)
const concurrency = computed(() => (settings.value.concurrency as number) ?? 4)
const respectGitignore = computed(() => (settings.value.respectGitignore as boolean) ?? true)
const autoCheckUpdate = computed(() => (settings.value.autoCheckUpdate as boolean) ?? true)
const customExcludeGlobs = computed(() => ((settings.value.customExcludeGlobs as string[]) ?? []).join('\n'))

async function saveGlobs(value: string): Promise<void> {
  await save('customExcludeGlobs', value.split('\n').map((l) => l.trim()).filter(Boolean))
}
</script>

<template>
  <div class="settings">
    <div class="settings__head">
      <h3 class="settings__title">设置</h3>
      <button class="settings__close" @click="emit('close')">×</button>
    </div>

    <div class="settings__body">
      <nav class="settings__tabs">
        <button
          v-for="tab in TABS"
          :key="tab.key"
          class="settings__tab"
          :class="{ 'settings__tab--active': activeTab === tab.key }"
          @click="activeTab = tab.key"
        >
          {{ tab.name }}
        </button>
      </nav>

      <div class="settings__panel">
        <!-- 通用 -->
        <template v-if="activeTab === 'general'">
          <label class="settings__row">
            <span>并发数（1-16）</span>
            <input
              type="range" min="1" max="16" :value="concurrency"
              @change="save('concurrency', Number(($event.target as HTMLInputElement).value))"
            />
            <span class="settings__value">{{ concurrency }}</span>
            <span v-if="dirtyRescan.has('concurrency')" class="settings__rescan-tag">需重扫</span>
          </label>
          <label class="settings__row">
            <span>尊重 .gitignore</span>
            <input
              type="checkbox" :checked="respectGitignore"
              @change="save('respectGitignore', ($event.target as HTMLInputElement).checked)"
            />
            <span v-if="dirtyRescan.has('respectGitignore')" class="settings__rescan-tag">需重扫</span>
          </label>
          <div class="settings__row">
            <span>引导与示例</span>
            <button class="settings__btn" :disabled="resettingGuide" @click="resetGuide">重置引导（下次启动重新显示）</button>
            <button class="settings__btn" :disabled="resettingSample" @click="resetSample">重置示例项目</button>
          </div>
        </template>

        <!-- 分析选项 -->
        <template v-else-if="activeTab === 'analyze'">
          <label class="settings__row settings__row--column">
            <span>自定义排除 Glob（每行一条）</span>
            <textarea
              class="settings__textarea"
              :value="customExcludeGlobs"
              rows="5"
              @change="saveGlobs(($event.target as HTMLTextAreaElement).value)"
            />
            <span v-if="dirtyRescan.has('customExcludeGlobs')" class="settings__rescan-tag">需重扫</span>
          </label>
        </template>

        <!-- 外观 -->
        <template v-else-if="activeTab === 'appearance'">
          <label class="settings__row">
            <span>主题</span>
            <select :value="themeValue" @change="save('theme', ($event.target as HTMLSelectElement).value)">
              <option value="system">跟随系统</option>
              <option value="light">浅色</option>
              <option value="dark">深色</option>
            </select>
          </label>
          <label class="settings__row">
            <span>编辑器字号</span>
            <input
              type="range" min="11" max="16" step="0.5" :value="editorFontSize"
              @change="save('editorFontSize', Number(($event.target as HTMLInputElement).value))"
            />
            <span class="settings__value">{{ editorFontSize }}</span>
          </label>
        </template>

        <!-- 诊断 -->
        <template v-else-if="activeTab === 'diagnostics'">
          <div class="settings__row">
            <span>导出诊断包（脱敏，不含项目源码）</span>
            <button class="settings__btn" @click="exportDiag">导出</button>
          </div>
          <div class="settings__row">
            <span>打开日志目录</span>
            <button class="settings__btn" @click="openDataDir">打开</button>
          </div>
          <div class="settings__row">
            <span>日志级别</span>
            <select :value="logLevel" @change="changeLogLevel(($event.target as HTMLSelectElement).value)">
              <option value="error">error</option>
              <option value="warn">warn</option>
              <option value="info">info</option>
              <option value="debug">debug（更详细，写入更多）</option>
            </select>
          </div>
          <div class="settings__logs">
            <p class="settings__section-title">最近日志（脱敏后）</p>
            <div v-if="recentLogs.length === 0" class="settings__muted">暂无日志</div>
            <div v-else class="settings__log-list">
              <code v-for="(entry, i) in recentLogs" :key="i" class="settings__log-line">
                {{ entry }}
              </code>
            </div>
          </div>
        </template>

        <!-- 隐私与更新 -->
        <template v-else>
          <div class="settings__privacy">
            <p class="settings__section-title">数据位置</p>
            <p class="settings__muted">{{ privacy?.dataDir ?? '读取中…' }}</p>
            <p class="settings__muted">{{ privacy?.sections.notSent }}</p>
            <button class="settings__btn" @click="openDataDir">打开数据目录</button>
          </div>
          <div class="settings__privacy">
            <p class="settings__section-title">更新</p>
            <label class="settings__row">
              <span>启动时自动检查更新（可关；关闭后本应用零出网）</span>
              <input
                type="checkbox" :checked="autoCheckUpdate"
                @change="save('autoCheckUpdate', ($event.target as HTMLInputElement).checked)"
              />
            </label>
            <button class="settings__btn" :disabled="checking" @click="checkUpdate">
              {{ checking ? '检查中…' : '检查更新' }}
            </button>
            <p v-if="updateInfo" class="settings__muted">
              {{ updateInfo.status === 'available'
                ? `有新版本 v${updateInfo.latestVersion}`
                : updateInfo.status === 'latest'
                  ? '已是最新版本'
                  : updateInfo.status === 'dev'
                    ? '开发模式：不检查更新'
                    : updateInfo.status === 'throttled'
                      ? '检查频率节流中（每周一次）'
                      : '检查失败（全静默，可稍后再试）' }}
            </p>
            <button
              v-if="updateInfo?.status === 'available' && updateInfo.releaseUrl"
              class="settings__btn settings__btn--primary"
              @click="openExternal(updateInfo.releaseUrl)"
            >
              前往下载
            </button>
            <button
              v-if="updateInfo?.status === 'available'"
              class="settings__btn"
              @click="skipThisVersion"
            >
              跳过此版本
            </button>
          </div>
          <div class="settings__privacy">
            <p class="settings__section-title">网络自检</p>
            <p class="settings__muted" :class="{ 'settings__muted--ok': netCheck?.outbound === 'none' }">
              {{ netCheck ? (netCheck.outbound === 'none' ? '无外联记录 ✓' : `存在外联：${netCheck.outbound}`) : '自检中…' }}
            </p>
            <p v-if="netCheck" class="settings__muted">{{ netCheck.note }}</p>
            <button class="settings__btn" @click="runNetCheck">重新自检</button>
          </div>
          <div class="settings__privacy">
            <p class="settings__section-title">清除全部本地数据</p>
            <p class="settings__muted">输入 DELETE 确认（项目内 .codescope/ 索引不会自动删除）</p>
            <div class="settings__wipe">
              <input v-model="wipeConfirm" placeholder="DELETE" />
              <button class="settings__btn settings__btn--danger" :disabled="wipeConfirm !== 'DELETE' || wiping" @click="wipeAll">
                {{ wiping ? '清除中…' : '清除' }}
              </button>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.settings {
  display: flex;
  flex-direction: column;
  height: 100%;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: calc(var(--spacing) * 3);
  }

  &__title {
    margin: 0;
  }

  &__close {
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 1.25rem;
    cursor: pointer;
  }

  &__body {
    display: flex;
    flex: 1;
    min-height: 0;
    gap: calc(var(--spacing) * 4);
  }

  &__tab {
    display: block;
    width: 100%;
    padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    text-align: left;
    cursor: pointer;

    &--active {
      background: var(--ice-color-primary, #4b5bd6);
      color: #fff;
    }
  }

  &__tabs {
    display: flex;
    flex-direction: column;
    width: 120px;
  }

  nav.settings__tab {
    display: block;
  }

  &__body > nav {
    display: flex;
    flex-direction: column;
    width: 120px;
    flex-shrink: 0;
  }

  &__panel {
    flex: 1;
    overflow-y: auto;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: calc(var(--spacing) * 3);
    padding: calc(var(--spacing) * 2) 0;

    &--column {
      flex-direction: column;
      align-items: flex-start;
    }
  }

  &__value {
    color: var(--color-text-secondary);
  }

  &__rescan-tag {
    padding: 0 calc(var(--spacing) * 1);
    border: 1px solid var(--ice-color-warning, #d48806);
    border-radius: var(--radius-sm);
    color: var(--ice-color-warning, #d48806);
    font-size: 0.75rem;
  }

  &__section-title {
    margin: 0 0 calc(var(--spacing) * 1);
    font-weight: 600;
  }

  &__muted {
    margin: calc(var(--spacing) * 1) 0;
    color: var(--color-text-tertiary);
    font-size: var(--text-sm, 0.8125rem);
    word-break: break-all;

    &--ok {
      color: var(--ice-color-success, #389e0d);
    }
  }

  &__privacy {
    display: flex;
    flex-direction: column;
    gap: calc(var(--spacing) * 1);
    padding: calc(var(--spacing) * 2) 0;
  }

  &__wipe {
    display: flex;
    gap: calc(var(--spacing) * 2);

    input {
      padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
      border: 1px solid var(--color-border-base);
      border-radius: var(--radius-sm);
      background: transparent;
      color: inherit;
    }
  }

  &__logs {
    display: flex;
    flex-direction: column;
    gap: calc(var(--spacing) * 1);
    padding: calc(var(--spacing) * 2) 0;
  }

  &__log-list {
    display: flex;
    flex-direction: column;
    gap: calc(var(--spacing) * 0.5);
    max-height: 220px;
    overflow-y: auto;
    padding: calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: var(--ice-color-bg-200, rgb(0 0 0 / 4%));
  }

  &__log-line {
    font-family: 'JetBrains Mono', Cascadia Code, Consolas, monospace;
    font-size: 0.6875rem;
    white-space: pre-wrap;
    word-break: break-all;
  }

  &__btn {
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 3);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    cursor: pointer;
    align-self: flex-start;

    &:disabled {
      opacity: 0.4;
      cursor: default;
    }

    &--primary {
      background: var(--ice-color-primary, #4b5bd6);
      border-color: var(--ice-color-primary, #4b5bd6);
      color: #fff;
    }

    &--danger {
      border-color: var(--ice-color-danger, #d4380d);
      color: var(--ice-color-danger, #d4380d);
    }
  }

  textarea.settings__row {
    width: 100%;
    padding: calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
    font-family: inherit;
  }

  select {
    padding: calc(var(--spacing) * 1) calc(var(--spacing) * 2);
    border: 1px solid var(--color-border-base);
    border-radius: var(--radius-sm);
    background: transparent;
    color: inherit;
  }
}
</style>
