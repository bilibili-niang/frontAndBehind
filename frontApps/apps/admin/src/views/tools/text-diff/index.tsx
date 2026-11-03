import { defineComponent, computed, ref } from 'vue'
import { Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { diffLines, diffStats } from '../utils/textDiff'

export const routeMeta: RouteMeta = {
  title: '文本比较',
  description: '双栏粘贴文本，逐行对比差异（新增/删除行高亮）。',
  keywords: ['diff', '文本比较', '差异', '对比'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 文本比较（W2）：LCS 行级 diff，内核见 utils/textDiff.ts */
export default defineComponent({
  name: 'ToolsTextDiff',
  setup() {
    const left = ref('')
    const right = ref('')

    const result = computed(() => {
      if (!left.value && !right.value) return null
      try {
        const rows = diffLines(left.value, right.value)
        return { ok: true as const, rows, stats: diffStats(rows) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    return () => (
      <ToolPageShell title="文本比较" description="粘贴两段文本，逐行输出差异。">
        <div class="tool-plain__panel">
          <div class="transform-pane">
            <div class="transform-pane__col">
              <span class="tool-plain__label">左（原始）</span>
              <Input type="textarea"
                value={left.value}
                autoSize={{ minRows: 8, maxRows: 16 }}
                onChange={(e: { target: { value: string } }) => (left.value = e.target.value)}
              />
            </div>
            <div class="transform-pane__col">
              <span class="tool-plain__label">右（修改）</span>
              <Input type="textarea"
                value={right.value}
                autoSize={{ minRows: 8, maxRows: 16 }}
                onChange={(e: { target: { value: string } }) => (right.value = e.target.value)}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          {!result.value ? null : !result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <>
              <div class="tool-plain__controls">
                <Tag color="green">+{result.value.stats.added} 行新增</Tag>
                <Tag color="red">-{result.value.stats.removed} 行删除</Tag>
                <Tag>{result.value.stats.unchanged} 行相同</Tag>
              </div>
              <div class="tool-plain__divider" />
              <div>
                {result.value.rows.map((row, idx) => (
                  <div key={idx} class={`diff-pane__row diff-pane__row--${row.kind === 'same' ? 'same' : row.kind}`}>
                    <span class="diff-pane__lineno">{row.kind === 'added' ? '' : row.leftNo}</span>
                    <span class="diff-pane__lineno">{row.kind === 'removed' ? '' : row.rightNo}</span>
                    <span class="diff-pane__content">
                      {row.kind === 'added' ? '+ ' : row.kind === 'removed' ? '- ' : '  '}
                      {row.text}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
