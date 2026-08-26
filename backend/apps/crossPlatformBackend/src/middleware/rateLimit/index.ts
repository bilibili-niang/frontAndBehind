import { Context, Next } from 'koa'
import { ctxBody, ResponseCode } from '@/utils'
import { info } from '@/config/log4j'

/**
 * 注册接口频率限制配置
 */
interface RateLimitConfig {
  /** 时间窗口（毫秒） */
  windowMs: number
  /** 窗口内最大请求次数 */
  max: number
  /** 触发限制时的提示消息 */
  message: string
}

const DEFAULT_CONFIG: RateLimitConfig = {
  windowMs: 60 * 1000, // 1 分钟
  max: 5,              // 最多 5 次注册
  message: '注册过于频繁，请 1 分钟后再试',
}

/**
 * 内存存储：key=客户端IP，value=请求时间戳数组（滑动窗口）
 */
const recordMap = new Map<string, number[]>()

/**
 * 清理过期记录（定时清理，避免内存泄漏）
 * 每分钟清理一次所有已过期的 IP 记录
 */
let cleanupTimer: NodeJS.Timeout | null = null
function startCleanup(config: RateLimitConfig) {
  if (cleanupTimer) return
  cleanupTimer = setInterval(() => {
    const now = Date.now()
    for (const [ip, timestamps] of recordMap.entries()) {
      const valid = timestamps.filter(t => now - t < config.windowMs)
      if (valid.length === 0) {
        recordMap.delete(ip)
      } else {
        recordMap.set(ip, valid)
      }
    }
  }, config.windowMs)
  // 防止定时器阻止进程退出
  cleanupTimer.unref()
}

/**
 * 频率限制中间件
 * @param customConfig 可选的覆盖配置
 *
 * @example
 * // 应用到注册接口
 * @middlewares([registerRateLimit()])
 * async register(ctx) { ... }
 */
export function registerRateLimit(customConfig?: Partial<RateLimitConfig>) {
  const config: RateLimitConfig = { ...DEFAULT_CONFIG, ...customConfig }

  // 启动后台清理
  startCleanup(config)

  return async (ctx: Context, next: Next) => {
    const ip = ctx.ip || ctx.request.ip || 'unknown'
    const now = Date.now()
    const windowStart = now - config.windowMs

    // 获取该 IP 的历史请求记录
    const timestamps = recordMap.get(ip) || []

    // 过滤出仍在时间窗口内的请求
    const recentRequests = timestamps.filter(t => t > windowStart)

    if (recentRequests.length >= config.max) {
      // 超限：计算剩余等待时间
      const oldestInWindow = Math.min(...recentRequests)
      const retryAfter = Math.ceil((oldestInWindow + config.windowMs - now) / 1000)

      info(`[RateLimit] IP=${ip} 注册频率超限，已拦截（下次可重试于 ${retryAfter}s 后）`)

      ctx.status = 429
      ctx.set('Retry-After', String(Math.max(1, retryAfter)))
      ctx.body = ctxBody({
        success: false,
        code: ResponseCode.TOO_MANY_REQUESTS,
        msg: config.message,
        data: { retryAfter },
      })
      return
    }

    // 记录本次请求时间
    recentRequests.push(now)
    recordMap.set(ip, recentRequests)

    info(`[RateLimit] IP=${ip} 注册请求通过（第 ${recentRequests.length}/${config.max} 次）`)

    await next()
  }
}
