import { defineComponent, computed, ref } from 'vue'
import { Button, Input, Select, TabPane, Tabs } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { parseCsv, recordsToMarkdownTable } from '../utils/jsonTools'

export const routeMeta: RouteMeta = {
  title: 'CSV 工具箱',
  description: 'CSV 预览、转 JSON / Markdown、GBK 系编码转 UTF-8、大文件按行分割。',
  keywords: ['csv', 'gbk', '编码转换', '分割', '表格'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

const ENCODINGS = [
  { label: 'UTF-8', value: 'utf-8' },
  { label: 'GBK', value: 'gbk' },
  { label: 'GB18030', value: 'gb18030' },
  { label: 'Big5', value: 'big5' }
]

/** 触发浏览器下载 */
function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

/**
 * CSV 工具箱（W2）：预览/转换 + 编码转换（浏览器原生 TextDecoder，GBK 系仅作源编码）+ 按行分割。
 * 纯本地处理，数据不出浏览器（FR-D8）。
 */
export default defineComponent({
  name: 'ToolsCsvTools',
  setup() {
    const activeTab = ref('preview')

    // —— Tab 1：预览 / 转 JSON / 转 Markdown —— //
    const csvText = ref('名称,波次,依赖\ntime-calculator,1,A\nmortgage-calculator,2,A')
    const parsed = computed(() => {
      if (!csvText.value.trim()) return { ok: true as const, columns: [] as string[], rows: [] as Record<string, string>[] }
      try {
        const records = parseCsv(csvText.value)
        return { ok: true as const, columns: Object.keys(records[0] ?? {}), rows: records }
      } catch (e) {
        return { ok: false as const, message: (e as Error).message }
      }
    })
    const jsonOutput = computed(() => (parsed.value.ok ? JSON.stringify(parsed.value.rows, null, 2) : ''))
    const mdOutput = computed(() => {
      if (!parsed.value.ok || !parsed.value.rows.length) return ''
      try {
        return recordsToMarkdownTable(parsed.value.rows)
      } catch {
        return ''
      }
    })

    // —— Tab 2：编码转换（源 GBK 系 → UTF-8）—— //
    const sourceEncoding = ref('gbk')
    const converted = ref('')
    const convertError = ref('')
    const convertFilename = ref('converted.csv')

    const handleConvertFile = (event: Event) => {
      const input = event.target as HTMLInputElement
      const file = input.files?.[0]
      if (!file) return
      convertFilename.value = file.name.replace(/\.[^.]*$/, '') + '-utf8.csv'
      convertError.value = ''
      file.arrayBuffer().then(
        (buffer) => {
          try {
            converted.value = new TextDecoder(sourceEncoding.value).decode(buffer)
          } catch (e) {
            convertError.value = `浏览器不支持该编码：${(e as Error).message}`
          }
        },
        () => (convertError.value = '文件读取失败')
      )
      input.value = ''
    }

    // —— Tab 3：按行分割 —— //
    const chunkSize = ref(100)
    const chunks = computed<string[]>(() => {
      if (!csvText.value.trim()) return []
      const lines = csvText.value.split(/\r?\n/)
      const out: string[] = []
      for (let i = 0; i < lines.length; i += chunkSize.value) {
        out.push(lines.slice(i, i + chunkSize.value).join('\n'))
      }
      return out
    })

    return () => (
      <ToolPageShell title="CSV 工具箱" description="预览、格式转换、编码转换与分割，全程本地处理。">
        <Tabs v-model:activeKey={activeTab.value}>
          <TabPane key="preview" tab="预览与转换">
            <div class="tool-plain__panel">
              <span class="tool-plain__label">CSV 文本（首行为表头）</span>
              <Input type="textarea"
                value={csvText.value}
                autoSize={{ minRows: 5, maxRows: 12 }}
                onChange={(e: { target: { value: string } }) => (csvText.value = e.target.value)}
              />
              <div class="tool-plain__divider" />
              {!parsed.value.ok ? (
                <div class="transform-pane__error" role="alert">{parsed.value.message}</div>
              ) : parsed.value.rows.length ? (
                <>
                  <span class="tool-plain__label">预览（{parsed.value.rows.length} 行）</span>
                  <div class="csv-pane__table-wrap">
                    <table class="csv-pane__table">
                      <thead>
                        <tr>
                          {parsed.value.columns.map((col) => (
                            <th key={col}>{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.value.rows.slice(0, 50).map((row, i) => (
                          <tr key={i}>
                            {parsed.value.columns.map((col) => (
                              <td key={col}>{row[col]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div class="tool-plain__divider" />
                  <div class="tool-plain__controls">
                    <Button
                      type="primary"
                      onClick={() => copyTextWithToast(jsonOutput.value, '已复制 JSON')}
                    >
                      复制为 JSON
                    </Button>
                    <Button
                      disabled={!mdOutput.value}
                      onClick={() => copyTextWithToast(mdOutput.value, '已复制 Markdown')}
                    >
                      复制为 Markdown
                    </Button>
                  </div>
                </>
              ) : null}
            </div>
          </TabPane>

          <TabPane key="encoding" tab="编码转换">
            <div class="tool-plain__panel">
              <p class="tool-plain__label">
                选中 GBK/GB18030/Big5 文件转为 UTF-8（浏览器限制：仅支持非 UTF-8 源 → UTF-8 目标）。
              </p>
              <div class="tool-plain__controls">
                <div class="tool-plain__field">
                  <span class="tool-plain__label">文件编码</span>
                  <Select
                    value={sourceEncoding.value}
                    options={ENCODINGS}
                    class="unit-pane__select"
                    onChange={(v: string) => (sourceEncoding.value = v)}
                  />
                </div>
                <input type="file" class="csv-pane__file" accept=".csv,.txt" onChange={handleConvertFile} />
              </div>
              {convertError.value ? (
                <>
                  <div class="tool-plain__divider" />
                  <div class="transform-pane__error" role="alert">{convertError.value}</div>
                </>
              ) : converted.value ? (
                <>
                  <div class="tool-plain__divider" />
                  <span class="tool-plain__label">转换结果（UTF-8）</span>
                  <Input type="textarea" value={converted.value} readonly autoSize={{ minRows: 5, maxRows: 12 }} />
                  <div class="tool-plain__divider" />
                  <Button type="primary" onClick={() => downloadText(convertFilename.value, converted.value)}>
                    下载 UTF-8 文件
                  </Button>
                </>
              ) : null}
            </div>
          </TabPane>

          <TabPane key="split" tab="按行分割">
            <div class="tool-plain__panel">
              <div class="tool-plain__controls">
                <div class="tool-plain__field">
                  <span class="tool-plain__label">每块行数</span>
                  <Input
                    value={String(chunkSize.value)}
                    onChange={(e: { target: { value: string } }) => {
                      const n = Math.floor(Number(e.target.value))
                      chunkSize.value = Number.isFinite(n) && n > 0 ? n : 1
                    }}
                  />
                </div>
              </div>
              <div class="tool-plain__divider" />
              {chunks.value.length ? (
                <>
                  <span class="tool-plain__label">共 {chunks.value.length} 块（内容取「预览与转换」Tab 的输入）</span>
                  <div class="csv-pane__chunks">
                    {chunks.value.map((chunk, i) => (
                      <div key={i} class="csv-pane__chunk">
                        <span class="csv-pane__chunk-label">第 {i + 1} 块（{chunk.split('\n').length} 行）</span>
                        <div class="tool-plain__actions">
                          <Button size="small" onClick={() => copyTextWithToast(chunk, `已复制第 ${i + 1} 块`)}>
                            复制
                          </Button>
                          <Button size="small" onClick={() => downloadText(`chunk-${i + 1}.csv`, chunk)}>
                            下载
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p class="tool-plain__label">请先在「预览与转换」粘贴内容</p>
              )}
            </div>
          </TabPane>
        </Tabs>
      </ToolPageShell>
    )
  }
})
