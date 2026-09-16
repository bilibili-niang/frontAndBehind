import { defineComponent, computed, ref } from 'vue'
import { Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { ipv4ToFormats } from '../utils/ipMath'

export const routeMeta: RouteMeta = {
  title: 'IP 地址格式转换',
  description: 'IPv4 转十进制、十六进制、二进制与 IPv6 映射地址（含短格式）。',
  keywords: ['ip', '格式转换', '十进制', '十六进制', 'ipv6 映射'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** IP 地址格式转换器（W2），内核见 utils/ipMath.ts */
export default defineComponent({
  name: 'ToolsIpv4AddressConverter',
  setup() {
    const input = ref('192.168.1.1')

    const result = computed(() => {
      try {
        return { ok: true as const, data: ipv4ToFormats(input.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    const rows = computed(() => {
      if (!result.value.ok) return []
      const f = result.value.data
      return [
        { label: '点分十进制', value: input.value.trim() },
        { label: '十进制整数', value: f.decimal },
        { label: '十六进制', value: f.hexadecimal },
        { label: '二进制', value: f.binary },
        { label: 'IPv6 映射（完整）', value: f.ipv6Mapped },
        { label: 'IPv6 映射（十六进制短格式）', value: f.ipv6Short }
      ]
    })

    return () => (
      <ToolPageShell title="IP 地址格式转换" description="输入 IPv4 地址，实时输出十进制/十六进制/二进制/IPv6 映射格式。">
        <div class="tool-plain__panel">
          <Input
            value={input.value}
            placeholder="如 192.168.1.1"
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value.ok && input.value.trim() ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <div class="unit-pane__grid">
              {rows.value.map((row) => (
                <button
                  key={row.label}
                  class="unit-pane__row"
                  onClick={() => copyTextWithToast(row.value, `已复制${row.label}`)}
                >
                  <span class="unit-pane__row-name">{row.label}</span>
                  <span class="unit-pane__row-value">{row.value}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
