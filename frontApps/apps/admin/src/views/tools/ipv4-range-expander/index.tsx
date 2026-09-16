import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { rangeToCidrs } from '../utils/ipMath'

export const routeMeta: RouteMeta = {
  title: 'IP 地址范围展开',
  description: '输入起止 IPv4 地址，展开为最简 CIDR 网段列表。',
  keywords: ['ip', '范围展开', 'cidr', '网段'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** IP 地址范围展开（W2），内核见 utils/ipMath.ts */
export default defineComponent({
  name: 'ToolsIpv4RangeExpander',
  setup() {
    const start = ref('192.168.0.0')
    const end = ref('192.168.0.255')

    const result = computed(() => {
      try {
        return { ok: true as const, ...rangeToCidrs(start.value, end.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    const joined = computed(() => (result.value.ok ? result.value.cidrs.join('\n') : ''))

    return () => (
      <ToolPageShell title="IP 地址范围展开" description="起止地址 → 最简 CIDR 块列表与地址总数。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">起始地址</span>
              <Input
                value={start.value}
                placeholder="如 192.168.0.0"
                onChange={(e: { target: { value: string } }) => (start.value = e.target.value)}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">结束地址</span>
              <Input
                value={end.value}
                placeholder="如 192.168.0.255"
                onChange={(e: { target: { value: string } }) => (end.value = e.target.value)}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          {!result.value.ok && (start.value.trim() || end.value.trim()) ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : result.value.ok ? (
            <div class="tool-plain__result">
              <span class="tool-plain__label">
                共 {result.value.cidrs.length} 个 CIDR 块 · {result.value.total.toLocaleString('zh-CN')} 个地址
              </span>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={joined.value} readonly autoSize={{ minRows: 3, maxRows: 14 }} />
                <Button type="primary" onClick={() => copyTextWithToast(joined.value, '已复制全部网段')}>
                  复制全部
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
