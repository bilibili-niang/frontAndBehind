import { defineComponent, onBeforeUnmount, ref } from 'vue'
import { Button, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { formatFileSize } from '@pkg/utils'
import { base64Decode, base64Encode } from '../utils/textTransform'

export const routeMeta: RouteMeta = {
  title: 'Base64 文件编码',
  description: '文件与 Base64 互转：文件转 Data URL/Base64，Base64 还原下载，全程本地。',
  keywords: ['base64', '文件', 'data url', '编码', '解码'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface LoadedFile {
  name: string
  size: number
  base64: string
}

/** 文件 ↔ Base64（W3）：读取用 FileReader，还原走 Blob 下载；数据不出浏览器 */
export default defineComponent({
  name: 'ToolsBase64FileConverter',
  setup() {
    const loaded = ref<LoadedFile | null>(null)
    const error = ref('')
    const decodeInput = ref('')
    const decodedInfo = ref<{ name: string; url: string } | null>(null)

    const handleFile = (event: Event) => {
      const input = event.target as HTMLInputElement
      const file = input.files?.[0]
      input.value = ''
      if (!file) return
      error.value = ''
      if (file.size > 5 * 1024 * 1024) {
        error.value = '文件超过 5MB，转出的 Base64 会非常大，建议拆分'
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        const result = String(reader.result ?? '')
        loaded.value = {
          name: file.name,
          size: file.size,
          base64: result.slice(result.indexOf(',') + 1)
        }
      }
      reader.onerror = () => (error.value = '文件读取失败')
      reader.readAsDataURL(file)
    }

    const dataUrl = ref('')
    const buildDataUrl = () => {
      if (!loaded.value) return
      dataUrl.value = `data:application/octet-stream;base64,${loaded.value.base64}`
    }

    const tryDecode = () => {
      error.value = ''
      // blob URL 用后即弃：重建前先释放上一次，避免累积泄漏
      if (decodedInfo.value) URL.revokeObjectURL(decodedInfo.value.url)
      decodedInfo.value = null
      const raw = decodeInput.value.trim()
      if (!raw) return
      try {
        const bytes = base64Decode(raw)
        const blob = new Blob([bytes])
        decodedInfo.value = {
          name: `decoded-${Date.now()}.txt`,
          url: URL.createObjectURL(blob)
        }
      } catch (e) {
        error.value = `解码失败：${(e as Error).message}`
      }
    }

    onBeforeUnmount(() => {
      if (decodedInfo.value) URL.revokeObjectURL(decodedInfo.value.url)
    })

    return () => (
      <ToolPageShell title="Base64 文件编码" description="文件 → Base64 / Data URL；Base64 → 还原下载。全程本地。">
        <div class="tool-plain__panel">
          <span class="tool-plain__label">文件 → Base64</span>
          <input type="file" class="csv-pane__file" onChange={handleFile} />
          {error.value ? <div class="transform-pane__error" role="alert">{error.value}</div> : null}
          {loaded.value ? (
            <>
              <div class="tool-plain__divider" />
              <p class="tool-plain__label">
                {loaded.value.name}（{formatFileSize(loaded.value.size)}）→ Base64 {loaded.value.base64.length.toLocaleString('zh-CN')} 字符
              </p>
              <div class="tool-plain__result-row">
                <Input type="textarea" value={loaded.value.base64} readonly autoSize={{ minRows: 4, maxRows: 10 }} />
                <div class="tool-plain__actions">
                  <Button type="primary" onClick={() => copyTextWithToast(loaded.value?.base64 ?? '', '已复制 Base64')}>
                    复制
                  </Button>
                  <Button onClick={buildDataUrl}>生成 Data URL</Button>
                </div>
              </div>
              {dataUrl.value ? (
                <div class="tool-plain__result-row">
                  <Input value={dataUrl.value} readonly onChange={() => {}} />
                  <Button onClick={() => copyTextWithToast(dataUrl.value, '已复制 Data URL')}>复制 URL</Button>
                </div>
              ) : null}
            </>
          ) : null}
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">Base64 → 文件</span>
          <div class="tool-plain__result-row">
            <Input
              value={decodeInput.value}
              placeholder="粘贴 Base64 字符串…"
              onChange={(e: { target: { value: string } }) => (decodeInput.value = e.target.value)}
            />
            <Button onClick={tryDecode}>还原</Button>
          </div>
          {decodedInfo.value ? (
            <p class="tool-plain__label">
              <a href={decodedInfo.value.url} download={decodedInfo.value.name}>点此下载还原文件</a>（按文本处理）
            </p>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
