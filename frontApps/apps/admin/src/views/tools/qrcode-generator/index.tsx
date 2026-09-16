import { defineComponent, computed, ref, watch } from 'vue'
import { Button, Input, InputNumber } from '@pkg/ui'
import QRCode from 'qrcode'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'

export const routeMeta: RouteMeta = {
  title: '二维码生成器',
  description: '文本/链接生成二维码，尺寸与边距可调，支持 PNG 下载，全程本地。',
  keywords: ['二维码', 'qrcode', '生成', '扫码'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 二维码生成器（W4）：qrcode 库本地渲染 canvas + PNG 下载 */
export default defineComponent({
  name: 'ToolsQrcodeGenerator',
  setup() {
    const text = ref('https://zandian.fight4beauty.com/tools')
    const size = ref(280)
    const margin = ref(2)
    const dataUrl = ref('')
    const error = ref('')

    const regenerate = async () => {
      if (!text.value.trim()) {
        dataUrl.value = ''
        error.value = ''
        return
      }
      try {
        dataUrl.value = await QRCode.toDataURL(text.value, {
          width: size.value,
          margin: margin.value,
          errorCorrectionLevel: 'M'
        })
        error.value = ''
      } catch (e) {
        error.value = (e as Error).message
        dataUrl.value = ''
      }
    }

    watch([text, size, margin], regenerate, { immediate: true })

    const download = () => {
      if (!dataUrl.value) return
      const anchor = document.createElement('a')
      anchor.href = dataUrl.value
      anchor.download = `qrcode-${Date.now()}.png`
      anchor.click()
    }

    return () => (
      <ToolPageShell title="二维码生成器" description="输入文本或链接，本地生成二维码并下载。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">内容</span>
          <Input type="textarea"
            value={text.value}
            autoSize={{ minRows: 2, maxRows: 6 }}
            onChange={(e: { target: { value: string } }) => (text.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">尺寸（px）</span>
              <InputNumber
                value={size.value}
                min={64}
                max={1024}
                step={16}
                precision={0}
                onChange={(v: number | string | null) => (size.value = Math.min(1024, Math.max(64, Math.floor(Number(v) || 280))))}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">边距（格）</span>
              <InputNumber
                value={margin.value}
                min={0}
                max={8}
                precision={0}
                onChange={(v: number | string | null) => (margin.value = Math.min(8, Math.max(0, Math.floor(Number(v) ?? 2))))}
              />
            </div>
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : dataUrl.value ? (
            <div class="qr-pane__result">
              <img class="qr-pane__image" src={dataUrl.value} alt="二维码预览" />
              <Button type="primary" onClick={download}>下载 PNG</Button>
            </div>
          ) : (
            <p class="tool-plain__label">输入内容后自动生成</p>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
