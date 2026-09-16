import { defineComponent, computed, ref } from 'vue'
import { Button, Input, InputNumber } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { buildSvgPlaceholder, svgToDataUrl } from '../utils/svgPlaceholder'

export const routeMeta: RouteMeta = {
  title: '图片占位符生成器',
  description: '自定义宽高、文字、配色生成 SVG 占位图，复制 SVG / Base64 或下载。',
  keywords: ['占位图', 'svg', 'placeholder', '图片'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** SVG 占位图（W4），内核见 utils/svgPlaceholder.ts */
export default defineComponent({
  name: 'ToolsSvgPlaceholderGenerator',
  setup() {
    const width = ref(400)
    const height = ref(240)
    const text = ref('')
    const bgColor = ref('#e8ebf5')
    const textColor = ref('#4f6ef7')

    const svg = computed(() => buildSvgPlaceholder({ width: width.value, height: height.value, text: text.value, bgColor: bgColor.value, textColor: textColor.value }))
    const dataUrl = computed(() => svgToDataUrl(svg.value))

    const download = () => {
      const blob = new Blob([svg.value], { type: 'image/svg+xml' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `placeholder-${width.value}x${height.value}.svg`
      anchor.click()
      URL.revokeObjectURL(url)
    }

    return () => (
      <ToolPageShell title="图片占位符生成器" description="开发占位图一键生成（SVG 矢量，任意缩放）。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">宽度</span>
              <InputNumber value={width.value} min={1} max={8000} precision={0}
                onChange={(v: number | string | null) => (width.value = Math.min(8000, Math.max(1, Math.floor(Number(v) || 400))))} />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">高度</span>
              <InputNumber value={height.value} min={1} max={8000} precision={0}
                onChange={(v: number | string | null) => (height.value = Math.min(8000, Math.max(1, Math.floor(Number(v) || 240))))} />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">文字（留空显示尺寸）</span>
              <Input value={text.value} placeholder="如 头像占位"
                onChange={(e: { target: { value: string } }) => (text.value = e.target.value)} />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">背景色</span>
              <Input value={bgColor.value} onChange={(e: { target: { value: string } }) => (bgColor.value = e.target.value)} />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">文字色</span>
              <Input value={textColor.value} onChange={(e: { target: { value: string } }) => (textColor.value = e.target.value)} />
            </div>
          </div>
          <div class="tool-plain__divider" />
          <div class="svg-pane__preview">
            <img src={dataUrl.value} alt="占位图预览" />
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <Button type="primary" onClick={() => copyTextWithToast(svg.value, '已复制 SVG 源码')}>复制 SVG</Button>
            <Button onClick={() => copyTextWithToast(dataUrl.value, '已复制 Base64 URL')}>复制 Base64</Button>
            <Button onClick={download}>下载 SVG</Button>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
