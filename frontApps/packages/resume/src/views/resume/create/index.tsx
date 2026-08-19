// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（15 处 TS2322 报错），统一在 ui 库重构时再放开
import './index.scss'
import { defineComponent, onMounted, ref, computed, watch } from 'vue'
import { ROUTE_META_PURE } from '@pkg/core'
import Center from './components/center'
import Left from './components/left'
import Right from './components/right'
import { useResumeStore } from '@pkg/resume'
import { useRoute, useRouter } from 'vue-router'
import { $resumeDetail, $resumeCreate, $resumeUpdate, useUserStore } from '@pkg/core'
import { Button, Input, message } from '@pkg/ui'
import { toPng } from 'html-to-image'
import { PDFDocument } from 'pdf-lib'

// 缩放控制条拖拽相关
const sliderDragging = ref(false)
let sliderStartMouseX = 0
let sliderStartMouseY = 0
let sliderStartX = 0
let sliderStartY = 0
const sliderRef = ref<HTMLElement | null>(null)

export default defineComponent({
  name: 'resume-create-page',
  setup() {
    const store = useResumeStore()
    const route = useRoute()
    const router = useRouter()
    const id = String(route.query.id || '')
    const title = ref('未命名简历')
    const saving = ref(false)
    const qualityModal = ref(false)
    const exporting = ref(false)
    const quality = ref<'low'|'normal'|'high'>('normal')
    
    // 缩放相关状态
    const zoom = ref(store.themeConfig.canvasZoom ?? 1.0)
    const sliderX = ref<number | null>(null)
    const sliderY = ref<number | null>(null)
    
    const onZoomChange = (e: Event) => {
      const target = e.target as HTMLInputElement
      const newZoom = parseFloat(target.value)
      if (!isNaN(newZoom) && newZoom >= 0.3 && newZoom <= 2.0) {
        zoom.value = newZoom
        store.updateTheme({ canvasZoom: newZoom })
      }
    }
    
    const onSliderDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('input, button')) return
      sliderDragging.value = true
      sliderStartMouseX = e.clientX
      sliderStartMouseY = e.clientY
      sliderStartX = sliderX.value ?? 0
      sliderStartY = sliderY.value ?? 0
      window.addEventListener('mousemove', onSliderMove)
      window.addEventListener('mouseup', onSliderUp)
      e.preventDefault()
    }
    
    const onSliderMove = (e: MouseEvent) => {
      if (!sliderDragging.value) return
      const dx = e.clientX - sliderStartMouseX
      const dy = e.clientY - sliderStartMouseY
      // 相对于视口定位
      sliderX.value = sliderStartX + dx
      sliderY.value = sliderStartY + dy
    }
    
    const onSliderUp = () => {
      sliderDragging.value = false
      window.removeEventListener('mousemove', onSliderMove)
      window.removeEventListener('mouseup', onSliderUp)
      // 保存位置（相对于视口的绝对位置）
      store.updateTheme({ sliderPositionX: sliderX.value, sliderPositionY: sliderY.value })
    }
    
    // 回显缩放和控制条位置
    onMounted(async () => {
      if (store.themeConfig.canvasZoom !== undefined && store.themeConfig.canvasZoom !== null) {
        zoom.value = store.themeConfig.canvasZoom || 1.0
      }
      if (store.themeConfig.sliderPositionX !== undefined && store.themeConfig.sliderPositionX !== null) {
        sliderX.value = store.themeConfig.sliderPositionX || null
      }
      if (store.themeConfig.sliderPositionY !== undefined && store.themeConfig.sliderPositionY !== null) {
        sliderY.value = store.themeConfig.sliderPositionY || null
      }
    })
    const loadOrReset = async (rid: string) => {
      if (rid) {
        const res: any = await $resumeDetail(rid)
        const payload = res?.data?.data
        store.reset()
        store.fromJSON(payload || '{}')
        store.setResumeId(String(res?.data?.id || rid))
        title.value = res?.data?.title || title.value
      } else {
        store.reset()
        title.value = '未命名简历'
      }
    }
    onMounted(async () => { await loadOrReset(id) })
    const onSave = async () => {
      saving.value = true
      try {
        const uid = String(useUserStore().userInfo?.id || '')
        const payload = { userId: uid, data: store.toObject(), img: '', title: title.value }
        if (store.resumeId) {
          await $resumeUpdate(store.resumeId, payload as any)
          message.success('已保存修改')
        } else {
          const res: any = await $resumeCreate(payload as any)
          if (res?.data?.id) store.setResumeId(String(res.data.id))
          message.success('已创建并保存')
        }
      } catch (e: any) {
        message.error(e?.message || '保存失败')
      } finally {
        saving.value = false
      }
    }
    const onNew = async () => {
      try {
        const uid = String(useUserStore().userInfo?.id || '')
        const payload = { userId: uid, data: store.toObject(), img: '', title: title.value }
        const res: any = await $resumeCreate(payload as any)
        const newId = String(res?.data?.id || '')
        if (newId) {
          store.setResumeId(newId)
          await router.replace({ query: { id: newId } })
          message.success('已创建新简历')
        }
      } catch (e: any) {
        message.error(e?.message || '新建失败')
      }
    }
    const onExportPdf = () => {
      qualityModal.value = true
    }
    const confirmExport = async () => {
      qualityModal.value = false
      store.setActiveModule(null, null)
      exporting.value = true
      const node = document.querySelector('.a4-page') as HTMLElement
      if (!node) { exporting.value = false; return }
      document.body.classList.add('exporting-pdf')
      const pixelRatio = quality.value === 'high' ? 3 : quality.value === 'low' ? 1.5 : 2
      try {
        const dataUrl = await toPng(node, { cacheBust: true, pixelRatio, style: { boxShadow: 'none', margin: '0' } })
        const pngBytes = await fetch(dataUrl).then(r => r.arrayBuffer())
        const pdf = await PDFDocument.create()
        const img = await pdf.embedPng(pngBytes)
        const wPx = node.offsetWidth
        const hPx = node.offsetHeight
        const wPt = wPx * 0.75
        const hPt = hPx * 0.75
        const page = pdf.addPage([wPt, hPt])
        page.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt })
        const bytes = await pdf.save()
        const blob = new Blob([bytes], { type: 'application/pdf' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${title.value || 'resume'}.pdf`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
      } finally {
        document.body.classList.remove('exporting-pdf')
        exporting.value = false
      }
    }
    const inNewMode = computed(() => !route.query.id)
    watch(() => route.query.id, async (val) => { await loadOrReset(String(val || '')) })
    return () => (
      <div class="resume-create-page">
        <div class="resume-create-page__header">
          <div class="title-input">
            <Input hideDetails placeholder="请输入标题" modelValue={title.value} onUpdate:modelValue={(v: any) => (title.value = v)} />
          </div>
          {inNewMode.value && <Button variant="text" onClick={onNew}>新建</Button>}
          <Button variant="text" onClick={onExportPdf}>导出PDF</Button>
          {!inNewMode.value && <Button color="primary" loading={saving.value} onClick={onSave}>保存</Button>}
        </div>
        {qualityModal.value && (
          <div class="pdf-modal">
            <div class="modal-card">
              <div class="modal-title">选择导出质量</div>
              <div class="modal-body">
                <label class="radio"><input type="radio" name="quality" checked={quality.value==='low'} onChange={() => (quality.value='low')} /> 低</label>
                <label class="radio"><input type="radio" name="quality" checked={quality.value==='normal'} onChange={() => (quality.value='normal')} /> 普通</label>
                <label class="radio"><input type="radio" name="quality" checked={quality.value==='high'} onChange={() => (quality.value='high')} /> 高</label>
              </div>
              <div class="modal-actions">
                <Button variant="text" onClick={() => (qualityModal.value=false)}>取消</Button>
                <Button color="primary" onClick={confirmExport}>确定</Button>
              </div>
            </div>
          </div>
        )}
        {exporting.value && (
          <div class="global-overlay">
            <div class="card">
              <div class="spinner" />
              <div>正在导出 PDF ...</div>
            </div>
          </div>
        )}
        <Left />
        <Center />
        <Right />
        
        {/* 缩放控制条 - 固定在页面右下角 */}
        <div
          class="canvas-zoom-slider"
          ref={(el) => (sliderRef.value = el as HTMLElement)}
          onMousedown={onSliderDown}
          style={{
            position: 'fixed',
            ...(sliderX.value !== null ? { left: `${sliderX.value}px`, right: 'auto' } : { right: '16px', left: 'auto' }),
            ...(sliderY.value !== null ? { top: `${sliderY.value}px`, bottom: 'auto' } : { bottom: '16px', top: 'auto' }),
            cursor: sliderDragging.value ? 'grabbing' : 'grab'
          }}
        >
          <button class="canvas-zoom-slider__btn" onClick={() => { const v = Math.max(0.3, zoom.value - 0.1); zoom.value = v; store.updateTheme({ canvasZoom: v }) }} title="缩小">−</button>
          <input type="range" min="0.3" max="2.0" step="0.05" value={zoom.value} onInput={onZoomChange} class="canvas-zoom-slider__input" title="调整画布缩放" />
          <span class="canvas-zoom-slider__label">{Math.round(zoom.value * 100)}%</span>
          <button class="canvas-zoom-slider__btn" onClick={() => { const v = Math.min(2.0, zoom.value + 0.1); zoom.value = v; store.updateTheme({ canvasZoom: v }) }} title="放大">+</button>
        </div>
      </div>
    )
  }
})

export const routeMeta = {
  title: '新建简历',
  hideInMenu: true,
  [ROUTE_META_PURE]: true,
  order: 2
}
