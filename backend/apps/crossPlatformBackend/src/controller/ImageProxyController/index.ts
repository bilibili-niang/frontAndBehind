/**
 * ImageProxyController - 同源图片代理（导出 PDF 用）
 *
 * 背景：简历头像存 R2 展示域 img.fight4beauty.com，该域无 CORS 头。
 * html-to-image 导出时重新 fetch 图片被浏览器 CORS 拦截，导致 toPng 抛 Event、
 * PDF 导出失败。前端导出前把跨域 img.src 临时换成同源 /api/image-proxy?url=...，
 * 由本接口转发取图，导出后恢复原 src。
 *
 * 安全：url 必须命中白名单域名（防 SSRF），只放行图片 MIME，只接受 GET。
 * 反滥用（2026-12-27）：本接口公开免鉴权，等价于白名单域名的开放反代，因此加
 * 单 IP 频率限制 + 响应体积上限，避免被外部刷带宽/内存。
 */
import { Context } from 'koa'
import { routeConfig } from 'koa-swagger-decorator'
import { middlewares } from 'koa-swagger-decorator'
import { ctxBody, ResponseCode } from '@/utils'
import { getErrorMessage } from '@/types/controller'
import { registerRateLimit } from '@/middleware/rateLimit'

/** 允许代理的域名白名单（仅自家 R2 展示域；新增需评审，勿放宽为任意 URL） */
const ALLOWED_HOSTS = new Set(['img.fight4beauty.com'])

/** 单次代理最大响应体积（10MB）：头像/封面远小于此，超出直接拒绝，避免内存与带宽被消耗 */
export const MAX_PROXY_BYTES = 10 * 1024 * 1024

/** 单 IP 频率限制：1 分钟 120 次（一次 PDF 导出通常只代理几张图，正常使用远低于阈值） */
const PROXY_RATE_LIMIT = registerRateLimit({
  windowMs: 60_000,
  max: 120,
  message: '图片代理请求过于频繁，请稍后再试'
})

class ImageProxyController {
  @routeConfig({
    method: 'get',
    path: '/image-proxy',
    summary: '同源图片代理（白名单域名，导出 PDF 用）',
    tags: ['系统', '上传']
  })
  @middlewares([PROXY_RATE_LIMIT])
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
      // 体积上限：先看声明的 content-length 快速拒绝，再对实际字节兜底校验
      const declaredLength = Number(res.headers.get('content-length') || 0)
      if (declaredLength > MAX_PROXY_BYTES) {
        ctx.status = 413
        ctx.body = ctxBody({ success: false, code: 413, msg: '图片体积超过代理上限', data: null })
        return
      }
      const body = Buffer.from(await res.arrayBuffer())
      if (body.byteLength > MAX_PROXY_BYTES) {
        ctx.status = 413
        ctx.body = ctxBody({ success: false, code: 413, msg: '图片体积超过代理上限', data: null })
        return
      }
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
