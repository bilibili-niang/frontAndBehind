/**
 * ExcelImportModal - Excel 资源清单导入弹窗
 *
 * 流程：选择 .xlsx → 调预览接口（解析+洗净+查重统计）→ 展示统计与样例 →
 * 确认后 emit('confirm', file)，由宿主（分享管理列表页）持有 useShareAsyncJob
 * 执行导入并接收 WS 进度——任务生命周期挂宿主，弹窗关闭不影响进度推送。
 * 需求：.docs/09-28/Excel导入资源功能需求.md
 */

import { defineComponent, ref, computed } from 'vue'
import { Button, message } from '@pkg/ui'
import { adminImportExcelPreview, type ExcelImportPreviewData } from '@/api/share'
import './index.scss'

const MAX_FILE_BYTES = 10 * 1024 * 1024

export default defineComponent({
  name: 'ExcelImportModal',
  emits: ['confirm', 'close'],
  setup(_, { emit }) {
    const file = ref<File | null>(null)
    const preview = ref<ExcelImportPreviewData | null>(null)
    const previewing = ref(false)
    const errorMsg = ref('')
    const dragging = ref(false)
    let fileInput: HTMLInputElement | null = null

    const canImport = computed(() => Boolean(preview.value && preview.value.parsed > 0))

    const loadPreview = async (f: File) => {
      previewing.value = true
      errorMsg.value = ''
      preview.value = null
      try {
        const res = await adminImportExcelPreview(f)
        if (res?.isSuccess()) {
          preview.value = res.getData()
        } else {
          errorMsg.value = res?.msg || '预览失败'
        }
      } catch (e: unknown) {
        errorMsg.value = (e as Error)?.message || '预览失败'
      } finally {
        previewing.value = false
      }
    }

    const acceptFile = (raw: File | undefined | null) => {
      if (!raw) return
      if (!/\.xlsx$/i.test(raw.name)) {
        message.warning('仅支持 .xlsx 文件')
        return
      }
      if (raw.size > MAX_FILE_BYTES) {
        message.warning('文件超过 10MB 上限')
        return
      }
      file.value = raw
      void loadPreview(raw)
    }

    const onInputChange = (e: Event) => {
      const input = e.target as HTMLInputElement
      acceptFile(input.files?.[0])
      // 允许重复选择同一文件
      input.value = ''
    }

    const onDrop = (e: DragEvent) => {
      dragging.value = false
      acceptFile(e.dataTransfer?.files?.[0])
    }

    const handleConfirm = () => {
      if (!file.value || !canImport.value) return
      const picked = file.value
      emit('confirm', picked)
    }

    const statusLabel = (status: number) => (status === 0 ? '有效' : '失效')

    return () => (
      <div class="admin-excel-import">
        <input
          ref={(el) => { fileInput = el as HTMLInputElement | null }}
          type="file"
          accept=".xlsx"
          class="admin-excel-import__input"
          onChange={onInputChange}
        />
        {!file.value ? (
          <div
            class={['admin-excel-import__dropzone', { 'admin-excel-import__dropzone--dragging': dragging.value }]}
            onClick={() => fileInput?.click()}
            onDragover={(e: DragEvent) => { e.preventDefault(); dragging.value = true }}
            onDragleave={() => { dragging.value = false }}
            onDrop={onDrop}
          >
            <div class="admin-excel-import__dropzone-title">点击或拖拽文件到此处</div>
            <div class="admin-excel-import__dropzone-hint">支持 .xlsx（≤10MB），自动识别「网盘」列并洗净入库</div>
          </div>
        ) : (
          <div class="admin-excel-import__file">
            <span class="admin-excel-import__file-name">{file.value.name}</span>
            <Button type="link" size="small" onClick={() => fileInput?.click()}>重新选择</Button>
          </div>
        )}

        {previewing.value && <div class="admin-excel-import__loading">解析中…</div>}

        {errorMsg.value && <div class="admin-excel-import__error">{errorMsg.value}</div>}

        {preview.value && (
          <div class="admin-excel-import__report">
            <div class="admin-excel-import__summary">
              <span class="admin-excel-import__count">
                可导入 <b>{preview.value.parsed}</b> 条
              </span>
              <span class="admin-excel-import__meta">
                共 {preview.value.totalRows} 行 / {preview.value.sheetCount} 个 sheet
              </span>
            </div>
            <div class="admin-excel-import__skipped">
              <span>占位文本 {preview.value.skipped.placeholder}</span>
              <span>空 {preview.value.skipped.empty}</span>
              <span>无效 {preview.value.skipped.invalidUrl}</span>
              <span>文件内重复 {preview.value.skipped.fileDup}</span>
              <span>库内已存在 {preview.value.skipped.dbExists}</span>
            </div>
            {preview.value.categoryUnmatched.length > 0 && (
              <div class="admin-excel-import__warn">
                未匹配分类（已落默认分类）：{preview.value.categoryUnmatched.join('、')}
              </div>
            )}
            {preview.value.samples.length > 0 && (
              <table class="admin-excel-import__table">
                <thead>
                  <tr>
                    <th>标题</th>
                    <th>平台</th>
                    <th>状态</th>
                    <th>分类</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.value.samples.slice(0, 5).map((s) => (
                    <tr key={`${s.sheet}-${s.row}`}>
                      <td class="admin-excel-import__cell-title" title={s.title}>{s.title}</td>
                      <td>{s.platform}</td>
                      <td>
                        <span class={['admin-excel-import__status', s.status === 0 ? 'admin-excel-import__status--ok' : 'admin-excel-import__status--off']}>
                          {statusLabel(s.status)}
                        </span>
                      </td>
                      <td>{s.categoryMatched ? s.categoryName : `${s.categoryName || '默认'}（默认）`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Button type="primary" block disabled={!canImport.value} onClick={handleConfirm}>
              {canImport.value ? `开始导入（${preview.value.parsed} 条）` : '没有可导入的新记录'}
            </Button>
          </div>
        )}
      </div>
    )
  }
})
