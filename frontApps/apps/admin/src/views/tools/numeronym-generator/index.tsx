import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { toNumeronym } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: '单词缩写生成器',
  description: '单词转 i18n 式数字缩写（internationalization → i18n）。',
  keywords: ['缩写', 'numeronym', 'i18n', '单词'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 缩写生成器（W3）：逐行转换，内核见 utils/textTransform.ts */
export default defineComponent({
  name: 'ToolsNumeronymGenerator',
  setup() {
    const input = ref('internationalization\nlocalization\naccessibility')

    const output = computed(() =>
      input.value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => line.split(/\s+/).map(toNumeronym).join(' '))
        .join('\n')
    )

    return () => (
      <ToolPageShell title="单词缩写生成器" description="每行单词转数字缩写（如 i18n、l10n、a11y）。">
        <div class="tool-plain__panel">
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">输入（每行一个或多个单词）</span>
              <Input type="textarea"
                value={input.value}
                autoSize={{ minRows: 6, maxRows: 14 }}
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">输出</span>
              <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 6, maxRows: 14 }} />
            </div>
          </div>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制结果')}>
              复制结果
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
