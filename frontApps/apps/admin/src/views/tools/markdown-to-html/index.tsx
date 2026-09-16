import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { markdownToHtml } from '../utils/markdownRender'

export const routeMeta: RouteMeta = {
  title: 'Markdown 转 HTML',
  description: 'Markdown 渲染为 HTML（标题/列表/表格/代码块），支持预览与打印 PDF。',
  keywords: ['markdown', 'html', 'md', '渲染', '转换'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Markdown 转 HTML（W3）：左 MD 右 HTML 源码 + 渲染预览，内核见 utils/markdownRender.ts */
export default defineComponent({
  name: 'ToolsMarkdownToHtml',
  setup() {
    const input = ref('# 攒点工具\n\n支持 **粗体**、*斜体*、`行内码` 与表格：\n\n| 工具 | 波次 |\n| --- | --- |\n| 时间计算器 | 1 |\n\n- 列表一\n- 列表二\n')

    const html = computed(() => (input.value.trim() ? markdownToHtml(input.value) : ''))

    const printHtml = () => {
      const win = window.open('', '_blank')
      if (!win) return
      win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>打印</title></head><body>${html.value}</body></html>`)
      win.document.close()
      win.print()
    }

    return () => (
      <ToolPageShell title="Markdown 转 HTML" description="粘贴 Markdown，输出 HTML 源码并实时预览。">
        <div class="tool-plain__panel">
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">Markdown</span>
              <Input type="textarea"
                value={input.value}
                autoSize={{ minRows: 10, maxRows: 22 }}
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">HTML 源码</span>
              <Input type="textarea" value={html.value} readonly autoSize={{ minRows: 10, maxRows: 22 }} />
            </div>
          </div>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!html.value} onClick={() => copyTextWithToast(html.value, '已复制 HTML')}>
              复制 HTML
            </Button>
            <Button disabled={!html.value} onClick={printHtml}>
              打印为 PDF
            </Button>
          </div>
          {html.value ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">预览</span>
              <div class="md-pane__preview" innerHTML={html.value} />
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
