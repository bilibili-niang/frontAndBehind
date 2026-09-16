import { defineComponent, ref } from 'vue'
import { Button, InputNumber, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'

export const routeMeta: RouteMeta = {
  title: '图片压缩',
  description: '本地图片压缩：质量控制 + 尺寸缩放，压缩前后对比，数据不出浏览器。',
  keywords: ['图片压缩', '压缩', 'webp', '图片处理'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface CompressResult {
  originalSize: number
  compressedSize: number
  dataUrl: string
  width: number
  height: number
  format: string
}

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

/** 图片压缩（W4）：canvas 重绘 toDataURL(webp/jpeg)；FR-D8 全程本地 */
export default defineComponent({
  name: 'ToolsImageCompressor',
  setup() {
    const quality = ref(0.8)
    const maxWidth = ref(0) // 0 = 原尺寸
    const source = ref<{ url: string; size: number; name: string } | null>(null)
    const result = ref<CompressResult | null>(null)
    const busy = ref(false)

    let sourceImage: HTMLImageElement | null = null

    const compress = () => {
      if (!sourceImage || !source.value) return
      busy.value = true
      const scale = maxWidth.value > 0 && sourceImage.width > maxWidth.value
        ? maxWidth.value / sourceImage.width
        : 1
      const width = Math.round(sourceImage.width * scale)
      const height = Math.round(sourceImage.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        busy.value = false
        return
      }
      ctx.drawImage(sourceImage, 0, 0, width, height)
      // PNG 透明图用 webp 保 alpha；其余同 webp
      const dataUrl = canvas.toDataURL('image/webp', quality.value)
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
      result.value = {
        originalSize: source.value.size,
        compressedSize: Math.round(base64.length * 0.75),
        dataUrl,
        width,
        height,
        format: 'WebP'
      }
      busy.value = false
    }

    const handleFile = (event: Event) => {
      const input = event.target as HTMLInputElement
      const file = input.files?.[0]
      input.value = ''
      if (!file) return
      result.value = null
      const reader = new FileReader()
      reader.onload = () => {
        const url = String(reader.result ?? '')
        source.value = { url, size: file.size, name: file.name }
        const image = new Image()
        image.onload = () => {
          sourceImage = image
          compress()
        }
        image.src = url
      }
      reader.readAsDataURL(file)
    }

    const download = () => {
      if (!result.value || !source.value) return
      const anchor = document.createElement('a')
      anchor.href = result.value.dataUrl
      anchor.download = source.value.name.replace(/\.[^.]*$/, '') + '-compressed.webp'
      anchor.click()
    }

    return () => (
      <ToolPageShell title="图片压缩" description="本地压缩为 WebP，质量与最大宽度可调，不出浏览器。">
        <div class="tool-plain__panel">
          <input type="file" class="csv-pane__file" accept="image/*" onChange={handleFile} />
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">质量（0.1~1）</span>
              <InputNumber value={quality.value} min={0.1} max={1} step={0.05}
                onChange={(v: number | string | null) => (quality.value = Math.min(1, Math.max(0.1, Number(v) || 0.8)))} />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">最大宽度（0=原尺寸）</span>
              <InputNumber value={maxWidth.value} min={0} max={10000} precision={0} step={100}
                onChange={(v: number | string | null) => (maxWidth.value = Math.max(0, Math.floor(Number(v) || 0)))} />
            </div>
            <Button type="primary" disabled={!source.value} loading={busy.value} onClick={compress}>
              重新压缩
            </Button>
          </div>
          {result.value && source.value ? (
            <>
              <div class="tool-plain__divider" />
              <div class="tool-plain__controls">
                <Tag>原始 {formatSize(result.value.originalSize)}</Tag>
                <Tag color={result.value.compressedSize < result.value.originalSize ? 'green' : 'red'}>
                  压缩后 {formatSize(result.value.compressedSize)}（
                  {result.value.compressedSize < result.value.originalSize
                    ? `省 ${((1 - result.value.compressedSize / result.value.originalSize) * 100).toFixed(1)}%`
                    : '反而更大，试试降质量'}
                  ）
                </Tag>
                <Tag>{result.value.width}×{result.value.height} · {result.value.format}</Tag>
              </div>
              <div class="tool-plain__divider" />
              <div class="svg-pane__preview">
                <img src={result.value.dataUrl} alt="压缩结果预览" />
              </div>
              <div class="tool-plain__divider" />
              <Button type="primary" onClick={download}>下载 WebP</Button>
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
