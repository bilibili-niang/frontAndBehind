import { defineComponent, computed, ref } from 'vue'
import { Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '网址解析',
  description: '把 URL 拆解为协议、主机名、端口、路径、查询参数等字段。',
  keywords: ['url', '解析', 'query', '参数'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface UrlRow {
  label: string
  value: string
}

/** 网址解析（W2）：new URL() 标准解析 + 查询参数逐项展开 */
export default defineComponent({
  name: 'ToolsUrlParser',
  setup() {
    const input = ref('https://user:pass@example.com:8080/path/page?name=zandian&tab=tools#section-1')

    const parsed = computed(() => {
      if (!input.value.trim()) return { ok: true as const, rows: [] as UrlRow[] }
      try {
        const url = new URL(input.value.trim())
        const rows: UrlRow[] = [
          { label: '协议', value: url.protocol.replace(':', '') },
          { label: '用户名', value: url.username },
          { label: '密码', value: url.password },
          { label: '主机名', value: url.hostname },
          { label: '端口', value: url.port || '(协议默认)' },
          { label: '主机', value: url.host },
          { label: '来源', value: url.origin },
          { label: '路径', value: url.pathname },
          { label: '查询串', value: url.search.replace(/^\?/, '') },
          { label: '哈希', value: url.hash.replace(/^#/, '') }
        ]
        for (const [key, value] of url.searchParams) {
          rows.push({ label: `参数 ${key}`, value })
        }
        return { ok: true as const, rows }
      } catch {
        return { ok: false as const, message: '不是合法的 URL' }
      }
    })

    return () => (
      <ToolPageShell title="网址解析" description="输入 URL，实时拆解为各组成字段，点击行复制。">
        <div class="tool-plain__panel">
          <Input
            value={input.value}
            placeholder="https://example.com/path?query=1"
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {parsed.value.ok ? (
            <div class="unit-pane__grid">
              {parsed.value.rows.map((row) => (
                <button
                  key={row.label}
                  class="unit-pane__row"
                  disabled={!row.value}
                  onClick={() => copyTextWithToast(row.value, `已复制${row.label}`)}
                >
                  <span class="unit-pane__row-name">{row.label}</span>
                  <span class="unit-pane__row-value">{row.value || '—'}</span>
                </button>
              ))}
            </div>
          ) : (
            <div class="transform-pane__error" role="alert">{parsed.value.message}</div>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
