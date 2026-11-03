import { defineComponent, computed, ref } from 'vue'
import { Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { diffJson } from '../utils/jsonTools'

export const routeMeta: RouteMeta = {
  title: 'JSON 差异比较',
  description: '双栏粘贴 JSON，结构化对比输出字段级差异。',
  keywords: ['json', 'diff', '差异', '比较'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const KIND_TAG: Record<string, { color: string; text: string }> = {
  added: { color: 'green', text: '新增' },
  removed: { color: 'red', text: '删除' },
  changed: { color: 'orange', text: '变更' }
}

/** JSON 差异比较（W2），内核见 utils/jsonTools.ts */
export default defineComponent({
  name: 'ToolsJsonDiff',
  setup() {
    const left = ref('')
    const right = ref('')

    const result = computed(() => {
      if (!left.value.trim() && !right.value.trim()) return null
      try {
        const rows = diffJson(JSON.parse(left.value), JSON.parse(right.value))
        return { ok: true as const, rows }
      } catch (e) {
        return { ok: false as const, message: `JSON 解析失败：${(e as Error).message}` }
      }
    })

    return () => (
      <ToolPageShell title="JSON 差异比较" description="粘贴两份 JSON，输出字段级差异（新增/删除/变更）。">
        <div class="tool-plain__panel">
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">左（基准）</span>
              <Input type="textarea"
                value={left.value}
                placeholder='{"a": 1}'
                autoSize={{ minRows: 8, maxRows: 18 }}
                onChange={(e: { target: { value: string } }) => (left.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">右（对比）</span>
              <Input type="textarea"
                value={right.value}
                placeholder='{"a": 2}'
                autoSize={{ minRows: 8, maxRows: 18 }}
                onChange={(e: { target: { value: string } }) => (right.value = e.target.value)}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          {!result.value ? null : !result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : result.value.rows.length === 0 ? (
            <p class="tool-plain__label">两份 JSON 完全一致</p>
          ) : (
            <div class="json-diff-pane__list">
              {result.value.rows.map((row) => (
                <div key={row.path} class="json-diff-pane__row">
                  <Tag color={KIND_TAG[row.kind].color}>{KIND_TAG[row.kind].text}</Tag>
                  <span class="json-diff-pane__path">{row.path}</span>
                  <div class="json-diff-pane__values">
                    {row.kind !== 'added' ? <pre class="json-diff-pane__old">-{row.left}</pre> : null}
                    {row.kind !== 'removed' ? <pre class="json-diff-pane__new">+{row.right}</pre> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
