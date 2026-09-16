import { defineComponent, computed, ref } from 'vue'
import { Input, JsonView } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { parseJwt } from '../utils/jsonTools'

export const routeMeta: RouteMeta = {
  title: '登录令牌解析',
  description: 'JWT 解码为 Header 与 Payload，本地解析不校验签名、不联网。',
  keywords: ['jwt', 'token', '解码', 'payload'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** JWT 解析器（W2），内核见 utils/jsonTools.ts */
export default defineComponent({
  name: 'ToolsJwtParser',
  setup() {
    const token = ref('')

    const parsed = computed(() => {
      if (!token.value.trim()) return null
      try {
        return { ok: true as const, data: parseJwt(token.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    return () => (
      <ToolPageShell title="登录令牌解析" description="粘贴 JWT（三段点分），解码 Header / Payload 展示。">
        <div class="tool-plain__panel">
          <Input type="textarea"
            value={token.value}
            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature"
            autoSize={{ minRows: 3, maxRows: 6 }}
            onChange={(e: { target: { value: string } }) => (token.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!parsed.value ? null : parsed.value.ok ? (
            <div class="jwt-pane__sections">
              <div class="jwt-pane__section">
                <div class="jwt-pane__section-head">
                  <span class="tool-plain__label">Header</span>
                  <button
                    class="jwt-pane__copy"
                    onClick={() => copyTextWithToast(JSON.stringify(parsed.value.ok ? parsed.value.data.header : null), '已复制 Header')}
                  >
                    复制
                  </button>
                </div>
                <JsonView data={parsed.value.data.header} />
              </div>
              <div class="jwt-pane__section">
                <div class="jwt-pane__section-head">
                  <span class="tool-plain__label">Payload</span>
                  <button
                    class="jwt-pane__copy"
                    onClick={() => copyTextWithToast(JSON.stringify(parsed.value.ok ? parsed.value.data.payload : null), '已复制 Payload')}
                  >
                    复制
                  </button>
                </div>
                <JsonView data={parsed.value.data.payload} />
              </div>
              <div class="jwt-pane__section">
                <span class="tool-plain__label">Signature（未校验）</span>
                <p class="jwt-pane__signature">{parsed.value.data.signature}</p>
              </div>
            </div>
          ) : (
            <div class="transform-pane__error" role="alert">{parsed.value.message}</div>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
