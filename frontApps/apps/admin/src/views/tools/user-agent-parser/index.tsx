import { defineComponent, computed, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { parseUserAgent } from '../utils/uaParser'

export const routeMeta: RouteMeta = {
  title: '浏览器版本信息查询',
  description: '解析 User-Agent：浏览器、渲染引擎、操作系统与设备类型。',
  keywords: ['user-agent', 'ua', '浏览器', '解析'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** UA 解析（W4），内核见 utils/uaParser.ts（手写规则，覆盖主流浏览器） */
export default defineComponent({
  name: 'ToolsUserAgentParser',
  setup() {
    const ua = ref(navigator.userAgent)

    const info = computed(() => parseUserAgent(ua.value))

    const rows = computed(() => [
      { label: '浏览器', value: `${info.value.browser} ${info.value.browserVersion}` },
      { label: '渲染引擎', value: `${info.value.engine} ${info.value.engineVersion}`.trim() },
      { label: '操作系统', value: `${info.value.os} ${info.value.osVersion}`.trim() },
      { label: '设备类型', value: info.value.deviceType },
      { label: '设备型号', value: info.value.deviceModel || '—' }
    ])

    return () => (
      <ToolPageShell title="浏览器版本信息查询" description="粘贴 UA 字符串（默认当前浏览器）解析。">
        <div class="tool-plain__panel">
          <div class="tool-plain__result-row">
            <Input
              value={ua.value}
              onChange={(e: { target: { value: string } }) => (ua.value = e.target.value)}
            />
            <Button onClick={() => (ua.value = navigator.userAgent)}>当前浏览器</Button>
          </div>
          <div class="tool-plain__divider" />
          <div class="unit-pane__grid">
            {rows.value.map((row) => (
              <div key={row.label} class="unit-pane__row-static">
                <span class="unit-pane__row-name">{row.label}</span>
                <span class="unit-pane__row-value">{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
