import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { formatSql } from '../utils/formatTools'

export const routeMeta: RouteMeta = {
  title: 'SQL 格式化',
  description: 'SQL 语句美化：关键字大写、子句断行缩进（轻量规则，非完整语法树）。',
  keywords: ['sql', '格式化', '美化', '缩进'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** SQL 格式化（W5），内核见 utils/formatTools.ts */
export default defineComponent({
  name: 'ToolsSqlPrettify',
  setup() {
    const input = ref('select id, name, created_at from orders where status = 1 and amount > 100 order by created_at desc limit 20')

    const output = computed(() => {
      if (!input.value.trim()) return ''
      try {
        return formatSql(input.value)
      } catch {
        return ''
      }
    })

    return () => (
      <ToolPageShell title="SQL 格式化" description="粘贴 SQL 自动美化（轻量规则，长嵌套建议人工复核）。">
        <div class="tool-plain__panel">
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">输入</span>
              <Input type="textarea"
                value={input.value}
                autoSize={{ minRows: 10, maxRows: 22 }}
                onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">格式化结果</span>
              <Input type="textarea" value={output.value} readonly autoSize={{ minRows: 10, maxRows: 22 }} />
            </div>
          </div>
          <div class="transform-pane__actions">
            <Button type="primary" disabled={!output.value} onClick={() => copyTextWithToast(output.value, '已复制 SQL')}>
              复制结果
            </Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
