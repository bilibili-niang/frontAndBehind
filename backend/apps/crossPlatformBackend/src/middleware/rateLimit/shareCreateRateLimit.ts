/**
 * Share 创建限流中间件
 *
 * Story: ENG-202
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.6
 *
 * 与 registerRateLimit 区别：
 *   - key 用 ctx.state.user.id（已登录用户），不是 IP
 *   - 默认 1 分钟内最多 5 次创建
 *   - 复用 recordMap 内存模式，重启即丢失（仅作软防护）
 *
 * 必须在 jwtMust 之后挂载，否则拿不到 userId
 */

import { Context, Next } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { info } from '@/config/log4j'

interface RateLimitConfig {
  windowMs: number
  max: number
  message: string
}

const DEFAULT_CONFIG: RateLimitConfig = {
  windowMs: 60 * 1000,
  max: 5,
  message: '发布过于频繁，请 1 分钟后再试'
}

const recordMap = new Map<string, number[]>()

let cleanupTimer: NodeJS.Timeout | null = null
function startCleanup(config: RateLimitConfig) {
  if (cleanupTimer) return
  cleanupTimer = setInterval(() => {
    const now = Date.now()
    for (const [key, timestamps] of recordMap.entries()) {
      const valid = timestamps.filter((t) => now - t < config.windowMs)
      if (valid.length === 0) recordMap.delete(key)
      else recordMap.set(key, valid)
    }
  }, config.windowMs)
  cleanupTimer.unref?.()
}

export function shareCreateRateLimit(customConfig?: Partial<RateLimitConfig>) {
  const config: RateLimitConfig = { ...DEFAULT_CONFIG, ...customConfig }
  startCleanup(config)

  return async (ctx: Context, next: Next) => {
    const userId = (ctx.state as any)?.user?.id || (ctx as any).decode?.id
    if (!userId) {
      // 没有 userId 时交给后续 jwtMust 报错，本中间件不重复处理
      await next()
      return
    }

    const now = Date.now()
    const windowStart = now - config.windowMs
    const key = `share-create:${userId}`
    const timestamps = recordMap.get(key) || []
    const recent = timestamps.filter((t) => t > windowStart)

    if (recent.length >= config.max) {
      const oldestInWindow = Math.min(...recent)
      const retryAfter = Math.ceil((oldestInWindow + config.windowMs - now) / 1000)
      info(`[RateLimit:share] userId=${userId} 创建频率超限（${recent.length}/${config.max}）`)
      ctx.status = 429
      ctx.set('Retry-After', String(Math.max(1, retryAfter)))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.TOO_MANY_REQUESTS,
        msg: config.message,
        data: { retryAfter }
      })
      return
    }

    recent.push(now)
    recordMap.set(key, recent)
    await next()
  }
}