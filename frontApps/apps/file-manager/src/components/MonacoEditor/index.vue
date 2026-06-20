<template>
  <div ref="editorContainer" class="monaco-editor-container">
    <div v-if="loading" class="monaco-editor-loading">编辑器加载中...</div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'

interface Props {
  modelValue: string
  language?: string
  theme?: string
  readOnly?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  language: 'plaintext',
  theme: 'vs-dark',
  readOnly: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const editorContainer = ref<HTMLElement>()
const loading = ref(true)
type MonacoModule = typeof import('monaco-editor')
type IStandaloneCodeEditor = MonacoModule['editor']['IStandaloneCodeEditor']
let monacoModule: MonacoModule | null = null
let editor: IStandaloneCodeEditor | null = null

async function initEditor() {
  if (!editorContainer.value) return

  if (!monacoModule) {
    const [monaco] = await Promise.all([
      import('monaco-editor'),
      import('monaco-editor/min/vs/editor/editor.main.css')
    ])
    monacoModule = monaco
  }

  if (!editorContainer.value || !monacoModule) return

  editor = monacoModule.editor.create(editorContainer.value, {
    value: props.modelValue,
    language: props.language,
    theme: props.theme,
    readOnly: props.readOnly,
    automaticLayout: true,
    minimap: { enabled: true },
    scrollBeyondLastLine: false,
    fontSize: 14,
    lineNumbers: 'on',
    roundedSelection: false,
    padding: { top: 16, bottom: 16 }
  })

  editor.onDidChangeModelContent(() => {
    emit('update:modelValue', editor?.getValue() || '')
  })
  loading.value = false
}

onMounted(() => {
  initEditor().catch((error) => {
    console.error('[MonacoEditor] init failed:', error)
    loading.value = false
  })
})

onBeforeUnmount(() => {
  if (editor) {
    editor.dispose()
    editor = null
  }
})

watch(() => props.modelValue, (newValue) => {
  if (editor && editor.getValue() !== newValue) {
    editor.setValue(newValue)
  }
})

watch(() => props.language, (newLanguage) => {
  if (editor && monacoModule) {
    monacoModule.editor.setModelLanguage(editor.getModel()!, newLanguage)
  }
})

watch(() => props.theme, (newTheme) => {
  monacoModule?.editor.setTheme(newTheme)
})

watch(() => props.readOnly, (newReadOnly) => {
  if (editor) {
    editor.updateOptions({ readOnly: newReadOnly })
  }
})

defineExpose({
  getEditor: () => editor
})
</script>

<style scoped lang="scss">
.monaco-editor-container {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 400px;
}

.monaco-editor-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary-color);
  background: var(--surface-variant-color);
}
</style>
