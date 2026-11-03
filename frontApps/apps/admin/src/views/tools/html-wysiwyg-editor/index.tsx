import { defineComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Button, Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '../tool-plain.scss'
import './index.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '网页可视化编辑器',
  description: '富文本所见即所得编辑（加粗/列表/链接/标题），可切换 HTML 源码。',
  keywords: ['富文本', '编辑器', 'wysiwyg', 'html'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const exec = (command: string, value?: string) => {
  document.execCommand(command, false, value)
}

/** 富文本编辑器（W5）：contenteditable + execCommand（原生方案，零依赖） */
export default defineComponent({
  name: 'ToolsHtmlWysiwygEditor',
  setup() {
    const editorRef = ref<HTMLDivElement | null>(null)
    const mode = ref<'rich' | 'source'>('rich')
    const html = ref('')
    const linkUrl = ref('https://')

    const syncFromEditor = () => {
      if (editorRef.value) html.value = editorRef.value.innerHTML
    }

    const switchMode = (next: 'rich' | 'source') => {
      if (mode.value === 'rich' && next === 'source') syncFromEditor()
      mode.value = next
    }

    const applyLink = () => {
      if (mode.value !== 'rich') return
      editorRef.value?.focus()
      exec('createLink', linkUrl.value || 'https://')
      syncFromEditor()
    }

    const onInput = () => syncFromEditor()

    onMounted(() => {
      if (editorRef.value) editorRef.value.innerHTML = html.value
    })
    // 富文本↔源码走三元条件切换，editor div 会被销毁重建；不回填的话新 div 为空，
    // 用户一输入/失焦就会用空内容覆盖源码里编辑过的 html（静默丢数据）
    watch(mode, (next) => {
      if (next !== 'rich') return
      void nextTick(() => {
        if (editorRef.value) editorRef.value.innerHTML = html.value
      })
    })
    onBeforeUnmount(syncFromEditor)

    return () => (
      <ToolPageShell title="网页可视化编辑器" description="原生 contenteditable 编辑，内容不出浏览器。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('bold') }}>B</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('italic') }}>I</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('underline') }}>U</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('formatBlock', '<h2>') }}>H2</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('formatBlock', '<p>') }}>正文</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('insertUnorderedList') }}>• 列表</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('insertOrderedList') }}>1. 列表</Button>
            <Button size="small" onClick={() => { editorRef.value?.focus(); exec('formatBlock', '<blockquote>') }}>引用</Button>
            <Input class="wysiwyg-pane__link" value={linkUrl.value}
              onChange={(e: { target: { value: string } }) => (linkUrl.value = e.target.value)} />
            <Button size="small" onClick={applyLink}>插入链接</Button>
            <Tag>execCommand 为浏览器原生 API（已进标准弃用轨道但全兼容）</Tag>
          </div>
          <div class="tool-plain__divider" />
          {mode.value === 'rich' ? (
            <div
              ref={editorRef}
              class="wysiwyg-pane__editor md-pane__preview"
              contenteditable
              onInput={onInput}
              onBlur={syncFromEditor}
            />
          ) : (
            <Input type="textarea"
              value={html.value}
              autoSize={{ minRows: 12, maxRows: 24 }}
              onChange={(e: { target: { value: string } }) => (html.value = e.target.value)}
            />
          )}
          <div class="transform-pane__actions">
            <Button onClick={() => switchMode(mode.value === 'rich' ? 'source' : 'rich')}>
              {mode.value === 'rich' ? '查看 HTML 源码' : '回到富文本'}
            </Button>
            <Button type="primary" onClick={() => copyTextWithToast(html.value, '已复制 HTML')}>复制 HTML</Button>
            <Button onClick={() => { html.value = ''; if (editorRef.value) editorRef.value.innerHTML = '' }}>清空</Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
