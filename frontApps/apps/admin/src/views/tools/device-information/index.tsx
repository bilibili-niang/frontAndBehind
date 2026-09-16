import { defineComponent, computed } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '设备信息',
  description: '浏览器、屏幕、系统与语言环境信息自动一览，点击复制。',
  keywords: ['设备信息', '浏览器', '屏幕', '分辨率', 'user agent'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface InfoRow { label: string; value: string }

/** 设备信息（W4）：navigator/screen 自动采集 */
export default defineComponent({
  name: 'ToolsDeviceInformation',
  setup() {
    const rows = computed<InfoRow[]>(() => {
      const nav = navigator
      const screenInfo = window.screen
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
      const cores = nav.hardwareConcurrency
      const memory = (nav as Navigator & { deviceMemory?: number }).deviceMemory
      return [
        { label: 'User Agent', value: nav.userAgent },
        { label: '平台', value: nav.platform || '—' },
        { label: '语言', value: nav.language + (nav.languages?.length ? `（${nav.languages.join(', ')}）` : '') },
        { label: '屏幕分辨率', value: `${screenInfo.width} × ${screenInfo.height}` },
        { label: '可用屏幕', value: `${screenInfo.availWidth} × ${screenInfo.availHeight}` },
        { label: '色深', value: `${screenInfo.colorDepth} 位` },
        { label: '设备像素比', value: String(window.devicePixelRatio) },
        { label: '视口', value: `${window.innerWidth} × ${window.innerHeight}` },
        { label: 'CPU 逻辑核心', value: cores ? String(cores) : '—' },
        { label: '内存（近似）', value: memory ? `${memory} GB` : '—' },
        { label: '时区', value: `${timezone}（UTC${-new Date().getTimezoneOffset() / 60 >= 0 ? '+' : ''}${-new Date().getTimezoneOffset() / 60}）` },
        { label: '触控', value: 'ontouchstart' in window ? '支持' : '不支持' },
        { label: 'Cookie 启用', value: nav.cookieEnabled ? '是' : '否' },
        { label: '在线状态', value: nav.onLine ? '在线' : '离线' },
        { label: 'Do Not Track', value: nav.doNotTrack === '1' ? '开启' : '关闭/未设置' }
      ]
    })

    const copyAll = () => {
      copyTextWithToast(rows.value.map((r) => `${r.label}: ${r.value}`).join('\n'), '已复制全部设备信息')
    }

    return () => (
      <ToolPageShell title="设备信息" description="当前浏览器与系统环境自动检测。">
        <div class="tool-plain__panel">
          <div class="unit-pane__grid">
            {rows.value.map((row) => (
              <button
                key={row.label}
                class="unit-pane__row unit-pane__row--wide"
                onClick={() => copyTextWithToast(row.value, `已复制${row.label}`)}
              >
                <span class="unit-pane__row-name">{row.label}</span>
                <span class="unit-pane__row-value">{row.value}</span>
              </button>
            ))}
          </div>
          <div class="tool-plain__divider" />
          <button class="jwt-pane__copy" onClick={copyAll}>复制全部</button>
        </div>
      </ToolPageShell>
    )
  }
})
