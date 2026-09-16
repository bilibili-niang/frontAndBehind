import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { lookupMacVendor } from '../utils/lookupTables'

export const routeMeta: RouteMeta = {
  title: 'MAC 地址查询',
  description: 'MAC 前缀查 OUI 厂商（内置常见厂商精选表），附完整数据指引。',
  keywords: ['mac', 'oui', '厂商', '网卡'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** MAC 厂商查询（W5），内核见 utils/lookupTables.ts（精选表，诚实降级） */
export default defineComponent({
  name: 'ToolsMacAddressLookup',
  setup() {
    const input = ref('8C:BE:BE')

    const result = computed(() => {
      if (!input.value.trim()) return null
      try {
        return { ok: true as const, data: lookupMacVendor(input.value) }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })

    return () => (
      <ToolPageShell title="MAC 地址查询" description="输入 MAC 前 3 段查厂商（本地精选表）。">
        <div class="tool-plain__panel">
          <Input
            value={input.value}
            placeholder="如 8C:BE:BE 或 00-1A-A1"
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value ? (
            <p class="tool-plain__label">输入后自动查询</p>
          ) : !result.value.ok ? (
            <div class="transform-pane__error" role="alert">{result.value.message}</div>
          ) : (
            <>
              <div class="unit-pane__grid">
                <div class="unit-pane__row-static">
                  <span class="unit-pane__row-name">OUI 前缀</span>
                  <span class="unit-pane__row-value">{result.value.data.oui}</span>
                </div>
                <div class="unit-pane__row-static unit-pane__row--wide">
                  <span class="unit-pane__row-name">厂商</span>
                  <span class="unit-pane__row-value">{result.value.data.vendor ?? '未命中精选表'}</span>
                </div>
              </div>
              <div class="tool-plain__divider" />
              <Button
                disabled={!result.value.data.vendor}
                onClick={() => copyTextWithToast(result.value?.ok ? (result.value.data.vendor ?? '') : '', '已复制厂商名')}
              >
                复制厂商
              </Button>
              <p class="tool-plain__label">{result.value.data.note}</p>
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
