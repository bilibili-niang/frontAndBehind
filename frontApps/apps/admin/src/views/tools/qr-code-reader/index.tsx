import { defineComponent, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import jsQR from 'jsqr'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '二维码解析',
  description: '上传图片解码二维码内容，本地解析不出浏览器。',
  keywords: ['二维码', '解析', '扫码', 'qrcode reader'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 二维码解析（W4）：jsQR + canvas，纯本地 */
export default defineComponent({
  name: 'ToolsQrCodeReader',
  setup() {
    const result = ref('')
    const error = ref('')
    const imageUrl = ref('')

    const handleFile = (event: Event) => {
      const input = event.target as HTMLInputElement
      const file = input.files?.[0]
      input.value = ''
      if (!file) return
      error.value = ''
      result.value = ''
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '')
        imageUrl.value = dataUrl
        const image = new Image()
        image.onload = () => {
          const canvas = document.createElement('canvas')
          canvas.width = image.width
          canvas.height = image.height
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            error.value = 'Canvas 初始化失败'
            return
          }
          ctx.drawImage(image, 0, 0)
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          const code = jsQR(imageData.data, imageData.width, imageData.height)
          if (code?.data) {
            result.value = code.data
          } else {
            error.value = '未在图片中识别到二维码（试试更清晰/更大的图）'
          }
        }
        image.onerror = () => (error.value = '图片加载失败')
        image.src = dataUrl
      }
      reader.onerror = () => (error.value = '文件读取失败')
      reader.readAsDataURL(file)
    }

    return () => (
      <ToolPageShell title="二维码解析" description="上传含二维码的图片，本地解码内容。">
        <div class="tool-plain__panel">
          <input type="file" class="csv-pane__file" accept="image/*" onChange={handleFile} />
          <div class="tool-plain__divider" />
          {error.value ? <div class="transform-pane__error" role="alert">{error.value}</div> : null}
          {imageUrl.value ? <img class="qr-pane__image" src={imageUrl.value} alt="上传的图片" /> : null}
          {result.value ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">解析结果</span>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={result.value} readonly autoSize={{ minRows: 2, maxRows: 8 }} />
                <Button type="primary" onClick={() => copyTextWithToast(result.value, '已复制解析结果')}>
                  复制
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
