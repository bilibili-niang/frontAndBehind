/**
 * ImageProxyController - 同源图片代理（导出 PDF 用）
 *
 * 背景：简历头像存 R2 展示域 img.fight4beauty.com，该域无 CORS 头。
 * html-to-image 导出时重新 fetch 图片被浏览器 CORS 拦截，导致 toPng 抛 Event、
 * PDF 导出失败。前端导出前把跨域 img.src 临时换成同源 /api/image-proxy?url=...，
 * 由本接口转发取图，导出后恢复原 src。
 *
 * 安全：url 必须命中白名单域名（防 SSRF），只放行图片 MIME，只接受 GET。
 */
import { Context } from 'koa'
import { routeConfig } from 'koa-swagger-decorator'
import { ctxBody, ResponseCode } from '@/utils'
import { getErrorMessage } from '@/types/controller'

/** 允许代理的域名白名单（仅自家 R2 展示域；新增需评审，勿放宽为任意 URL） */
const ALLOWED_HOSTS = new Set(['img.fight4beauty.com'])

class ImageProxyController {
  @routeConfig({
    method: 'get',
    path: '/image-proxy',
    summary: '同源图片代理（白名单域名，导出 PDF 用）',
    tags: ['系统', '上传']
  })
  async proxy(ctx: Context) {
    try {
      const raw = String((ctx.query as any)?.url || '')
      if (!raw) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '缺少 url 参数', data: null })
        return
      }
      let target: URL
      try {
        target = new URL(raw)
      } catch {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: 'url 格式非法', data: null })
        return
      }
      // SSRF 防线：协议与域名都必须在白名单内
      if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '域名不在白名单', data: null })
        return
      }

      const res = await fetch(target.toString(), {
        headers: { accept: 'image/*' },
        signal: AbortSignal.timeout(15_000)
      })
      if (!res.ok) {
        ctx.status = res.status
        ctx.body = ctxBody({ success: false, code: res.status, msg: `上游返回 ${res.status}`, data: null })
        return
      }
      const type = res.headers.get('content-type') || ''
      if (!type.startsWith('image/')) {
        ctx.body = ctxBody({ success: false, code: ResponseCode.BAD_REQUEST, msg: '上游非图片内容', data: null })
        return
      }
      const body = Buffer.from(await res.arrayBuffer())
      ctx.set('content-type', type)
      ctx.set('cache-control', 'public, max-age=86400')
      ctx.body = body
    } catch (e: unknown) {
      ctx.status = ResponseCode.INTERNAL_ERROR
      ctx.body = ctxBody({ success: false, code: ResponseCode.INTERNAL_ERROR, msg: `图片代理失败: ${getErrorMessage(e)}`, data: null })
    }
  }
}

export { ImageProxyController }
