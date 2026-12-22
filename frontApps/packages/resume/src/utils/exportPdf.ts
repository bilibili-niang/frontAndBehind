/**
 * PDF 导出（2026-11-19 自编辑页 confirmExport 抽取，公开分享页复用）
 *
 * 逐页截图 .a4-page → pdf-lib 组装标准 A4 PDF（每页 794×1123px ≈ 210×297mm）。
 * 图片型产物：版式像素级保真、文字不腰斩；文字不可选中（文字层走浏览器打印通道，
 * 双通道语义见 .docs/11-17/简历样式与导出补全需求.md）。
 *
 * 调用方职责：选好节点数组（document.querySelectorAll('.a4-pages .a4-page')）、
 * 导出前复位画布缩放（canvasZoom→1）、加/删 body.exporting-pdf 类——本 util 只做
 * 「节点数组 → 触发下载」这一段，不含任何视图状态。
 */
import { PDFDocument } from 'pdf-lib'
import { toPng } from 'html-to-image'

/**
 * 把节点内跨域图片的 src 临时换成同源代理，导出后恢复。
 *
 * html-to-image 导出时会重新 fetch 图片内联成 dataURL；R2 展示域 img.fight4beauty.com
 * 未配 CORS 头，跨域 fetch 被浏览器拦截 → toPng 抛 Event → 导出失败。
 * 这里改成同源 /api/image-proxy?url=...（后端白名单转发），导出期间图片仍可见，
 * 导出结束一律恢复原 src（含异常路径）。
 * 只处理 http(s) 跨域图片；data: / blob: / 同源图片原样保留。
 */
function proxyCrossOriginImages(nodes: HTMLElement[]): () => void {
  const origin = window.location.origin
  const restore: Array<{ img: HTMLImageElement; src: string }> = []
  for (const node of nodes) {
    for (const img of node.querySelectorAll('img')) {
      const src = img.getAttribute('src') || ''
      if (!/^https?:\/\//i.test(src)) continue
      try {
        if (new URL(src, origin).origin === origin) continue
      } catch {
        continue
      }
      const proxied = `${origin}/api/image-proxy?url=${encodeURIComponent(src)}`
      restore.push({ img, src })
      img.setAttribute('src', proxied)
    }
  }
  return () => {
    for (const { img, src } of restore) img.setAttribute('src', src)
  }
}

/** 等待节点内所有图片解码完成（含刚换成代理 URL 的），避免截图时拿到空白 */
async function waitImagesReady(nodes: HTMLElement[]): Promise<void> {
  const imgs = nodes.flatMap(n => Array.from(n.querySelectorAll('img')))
  await Promise.all(imgs.map(img => {
    if (img.complete && img.naturalWidth > 0) return Promise.resolve()
    return new Promise<void>(resolve => {
      const done = () => resolve()
      img.addEventListener('load', done, { once: true })
      img.addEventListener('error', done, { once: true })
      // 兜底：图片迟迟不回来也不能卡死导出
      setTimeout(done, 8000)
    })
  }))
}

export interface ExportResumePdfOptions {
  /** A4 页节点数组（.a4-pages .a4-page）；空数组抛错「未找到画布页面」 */
  nodes: HTMLElement[]
  /** 截图倍率：low=1.5 / normal=2 / high=3（与编辑器画质弹窗三档一致） */
  pixelRatio?: number
  /** 下载文件名（建议 `${title}.pdf`） */
  filename: string
  /** 逐页进度回调（编辑器弹「第 X / Y 页」，公开页可不接） */
  onProgress?: (done: number, total: number) => void
}

/** 逐页截图组装 PDF 并触发浏览器下载；失败向上抛错（调用方决定提示口径） */
export async function exportResumePdf(options: ExportResumePdfOptions): Promise<void> {
  const { nodes, pixelRatio = 2, filename, onProgress } = options
  if (!nodes.length) throw new Error('未找到画布页面')
  onProgress?.(0, nodes.length)

  const restoreImages = proxyCrossOriginImages(nodes)
  try {
    await waitImagesReady(nodes)
    const pdf = await PDFDocument.create()
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const dataUrl = await toPng(node, { cacheBust: true, pixelRatio, style: { boxShadow: 'none', margin: '0' } })
      const pngBytes = await fetch(dataUrl).then((r) => r.arrayBuffer())
      const img = await pdf.embedPng(pngBytes)
      const wPt = node.offsetWidth * 0.75
      const hPt = node.offsetHeight * 0.75
      const page = pdf.addPage([wPt, hPt])
      page.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt })
      onProgress?.(i + 1, nodes.length)
    }
    const bytes = await pdf.save()
    const blob = new Blob([bytes], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } finally {
    // 无论成功/失败都恢复原图 src，避免编辑器里图片被永久换成代理地址
    restoreImages()
  }
}
