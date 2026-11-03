import { defineComponent, ref } from 'vue'
import { Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import { formatFileSize } from '@pkg/utils'
import '@/components/ToolPageShell/toolPlain.scss'

export const routeMeta: RouteMeta = {
  title: 'PDF 电子签名检查',
  description: '检查 PDF 是否含数字签名结构（/SigFlags、/ByteRange、证书链标记），不做密码学验证。',
  keywords: ['pdf', '签名', '数字签名', '验签'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface CheckResult {
  fileName: string
  size: number
  hasSignatureFlag: boolean
  hasByteRange: boolean
  hasCertificate: boolean
  signatureCount: number
}

/**
 * PDF 签名检查（W5）：本地解析原始字节中的签名结构标记（诚实降级：
 * 只判断「有签名结构」，不做证书链/摘要完整性的密码学验证）。
 */
export default defineComponent({
  name: 'ToolsPdfSignatureChecker',
  setup() {
    const result = ref<CheckResult | null>(null)
    const error = ref('')
    const busy = ref(false)

    const handleFile = async (event: Event) => {
      const input = event.target as HTMLInputElement
      const file = input.files?.[0]
      input.value = ''
      if (!file) return
      if (!/\.pdf$/i.test(file.name)) {
        error.value = '请选择 PDF 文件'
        result.value = null
        return
      }
      error.value = ''
      busy.value = true
      try {
        const text = await file.text() // PDF 结构标记均为 ASCII，按文本扫
        result.value = {
          fileName: file.name,
          size: file.size,
          hasSignatureFlag: /\/SigFlags\b/.test(text),
          hasByteRange: /\/ByteRange\b/.test(text),
          hasCertificate: /\/Subtype\s*\/Widget|\/Cert\b|\/Contents\s*<|\/AP\b/.test(text),
          signatureCount: (text.match(/\/ByteRange\b/g) ?? []).length
        }
      } catch (e) {
        error.value = `解析失败：${(e as Error).message}`
      } finally {
        busy.value = false
      }
    }

    const verdict = () => {
      if (!result.value) return null
      const { hasSignatureFlag, hasByteRange } = result.value
      if (hasSignatureFlag && hasByteRange) return { color: 'green', text: '含数字签名结构（acrobat 签名域）' }
      if (hasByteRange) return { color: 'orange', text: '含 ByteRange 签名数据，但缺 /SigFlags 标记' }
      return { color: 'red', text: '未检出数字签名结构' }
    }

    return () => (
      <ToolPageShell title="PDF 电子签名检查" description="上传 PDF 检查是否含数字签名（本地解析，文件不上传）。">
        <div class="tool-plain__panel">
          <input type="file" class="csv-pane__file" accept=".pdf" onChange={handleFile} disabled={busy.value} />
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : result.value ? (
            <>
              <div class="tool-plain__controls">
                <Tag color={verdict()?.color}>{verdict()?.text}</Tag>
                <Tag>签名数据 {result.value.signatureCount} 处</Tag>
              </div>
              <div class="tool-plain__divider" />
              <div class="unit-pane__grid">
                {[
                  { label: '/SigFlags（签名标志）', value: result.value.hasSignatureFlag ? '存在' : '不存在' },
                  { label: '/ByteRange（签名覆盖范围）', value: result.value.hasByteRange ? '存在' : '不存在' },
                  { label: '证书/外观对象', value: result.value.hasCertificate ? '存在' : '不存在' },
                  { label: '文件大小', value: formatFileSize(result.value.size) }
                ].map((row) => (
                  <div key={row.label} class="unit-pane__row-static unit-pane__row--wide">
                    <span class="unit-pane__row-name">{row.label}</span>
                    <span class="unit-pane__row-value">{row.value}</span>
                  </div>
                ))}
              </div>
              <p class="tool-plain__label">
                说明：本工具只检查签名结构存在性；证书链有效性、文档签署后是否被改动请用 Adobe Acrobat 等完整验证。
              </p>
            </>
          ) : (
            <p class="tool-plain__label">选择 PDF 后自动检查</p>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
