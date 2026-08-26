import * as log4js from 'log4js'
import path from 'path'
import { ensureDirSync } from '@behind/common'

const logDirectory = path.join(path.resolve(__dirname, '../..'), 'src', 'logs')
ensureDirSync(logDirectory)

log4js.addLayout('customJson', () => {
  return (logEvent) => {
    const date = new Date(logEvent.startTime)
    const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}.${String(date.getMilliseconds()).padStart(3, '0')}`
    return `[${formattedDate}] ${logEvent.data.join(' ')}`
  }
})

log4js.configure({
  appenders: {
    console: {
      type: 'console',
      layout: { type: 'customJson' }
    },
    detailLog: {
      type: 'file',
      filename: path.join(logDirectory, 'detail.log'),
      layout: { type: 'customJson' }
    },
    normalLog: {
      type: 'file',
      filename: path.join(logDirectory, 'normal.log'),
      layout: { type: 'customJson' }
    },
    warnErrorLog: {
      type: 'file',
      filename: path.join(logDirectory, 'warn_error.log'),
      layout: { type: 'customJson' }
    },
    cronLog: {
      type: 'file',
      filename: path.join(logDirectory, 'cron.log'),
      layout: { type: 'customJson' },
      maxLogSize: 10 * 1024 * 1024, // 10MB 自动轮转
      backups: 5 // 保留 5 个历史文件
    }
  },
  categories: {
    trace: { appenders: ['detailLog', 'console'], level: 'trace' },
    debug: { appenders: ['detailLog', 'console'], level: 'debug' },
    info: { appenders: ['normalLog', 'console'], level: 'info' },
    warn: { appenders: ['warnErrorLog', 'console'], level: 'warn' },
    error: { appenders: ['warnErrorLog', 'console'], level: 'error' },
    fatal: { appenders: ['warnErrorLog', 'console'], level: 'fatal' },
    cron: { appenders: ['cronLog', 'console'], level: 'info' },
    detailOnly: { appenders: ['detailLog'], level: 'trace' },
    default: { appenders: ['console'], level: 'info' }
  }
})

const traceLogger = log4js.getLogger('trace')
const debugLogger = log4js.getLogger('debug')
const infoLogger = log4js.getLogger('info')
const warnLogger = log4js.getLogger('warn')
const errorLogger = log4js.getLogger('error')
const fatalLogger = log4js.getLogger('fatal')
const cronLogger = log4js.getLogger('cron')
const detailOnlyLogger = log4js.getLogger('detailOnly')

export interface LogContext {
  ip?: string
  method?: string
  path?: string
  statusCode?: number
  headers?: Record<string, unknown>
  payload?: unknown
  userAgent?: string
  [key: string]: unknown
}

const formatMessage = (message: string, context?: unknown): string => {
  if (context === undefined || context === null) return message
  // LogContext 形态：带有 ip 字段时，作为前缀
  if (typeof context === 'object' && 'ip' in context) {
    const ctx = context as { ip?: unknown }
    if (typeof ctx.ip === 'string' && ctx.ip) {
      return `[IP:${ctx.ip}] ${message}`
    }
    return message
  }
  // Error 对象：序列化 message、stack 以及可枚举属性（Sequelize 错误通常把 mysql2 原始报错放在 parent/original/sql/code/errno 上）
  if (context instanceof Error) {
    const lines: string[] = []
    if (context.message) lines.push(`message=${context.message}`)
    if (context.stack) lines.push(context.stack)
    try {
      const extras: string[] = []
      for (const key of Object.getOwnPropertyNames(context)) {
        if (key === 'message' || key === 'stack') continue
        const value = (context as unknown as Record<string, unknown>)[key]
        if (value instanceof Error) {
          extras.push(`${key}=${value.message || value.stack || String(value)}`)
        } else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          extras.push(`${key}=${value}`)
        } else if (value !== undefined && value !== null) {
          try {
            extras.push(`${key}=${JSON.stringify(value)}`)
          } catch {
            extras.push(`${key}=${String(value)}`)
          }
        }
      }
      if (extras.length) lines.push(extras.join(' '))
    } catch {
      // 序列化失败不影响主流程
    }
    return `${message} ${lines.join('\n')}`
  }
  // 其他对象：尝试 JSON 序列化
  if (typeof context === 'object') {
    try {
      return `${message} ${JSON.stringify(context)}`
    } catch {
      return `${message} ${String(context)}`
    }
  }
  // 原始类型
  return `${message} ${String(context)}`
}

const ILLEGAL_ROUTE_WHITELIST: RegExp[] = [
  /^\/swagger(?:-|\/)?/i,
  /^\/docs?/i,
  /^\/favicon\.ico$/i,
  /\.(?:html|css|js|png|jpg|jpeg|gif|svg|ico|txt|map|log)$/i
]

const persistIfIllegal = async (level: string, reason: string, context?: LogContext) => {
  try {
    const method = context?.method
    const reqPath = context?.path
    if (!method || !reqPath) return
    if (ILLEGAL_ROUTE_WHITELIST.some((reg) => reg.test(reqPath))) return

    const { isLegalRoute } = await import('@/router')
    const legal = isLegalRoute(method, reqPath)
    if (!legal) {
      await logIllegalRequest({
        ip: context?.ip,
        method,
        path: reqPath,
        statusCode: context?.statusCode,
        level,
        reason,
        headers: context?.headers,
        payload: context?.payload,
        userAgent: context?.userAgent
      })
    }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    try {
      errorLogger.error(`非法路由持久化失败: ${errorMsg}`)
    } catch {
      // noop
    }
  }
}

const trace = (e: string, context?: unknown) => {
  traceLogger.trace(formatMessage(e, context))
  persistIfIllegal('trace', e, context as LogContext | undefined)
}

const debug = (e: string, context?: unknown) => {
  debugLogger.debug(formatMessage(e, context))
  persistIfIllegal('debug', e, context as LogContext | undefined)
}

const info = (e: string, context?: unknown) => {
  infoLogger.info(formatMessage(e, context))
  persistIfIllegal('info', e, context as LogContext | undefined)
}

const warn = (e: string, context?: unknown) => {
  warnLogger.warn(formatMessage(e, context))
  persistIfIllegal('warn', e, context as LogContext | undefined)
}

const error = (e: string, context?: unknown) => {
  errorLogger.error(formatMessage(e, context))
  persistIfIllegal('error', e, context as LogContext | undefined)
}

const fatal = (e: string, context?: unknown) => {
  fatalLogger.fatal(formatMessage(e, context))
  persistIfIllegal('fatal', e, context as LogContext | undefined)
}

/** 定时任务专用日志（输出到 cron.log） */
const cron = (e: string, context?: unknown) => {
  cronLogger.info(formatMessage(e, context))
}

export {
  trace,
  debug,
  info,
  warn,
  error,
  fatal,
  cron,
  detailOnlyLogger
}

export interface IllegalRequestLog {
  ip?: string
  method?: string
  path?: string
  statusCode?: number
  level?: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal' | string
  reason?: string
  headers?: any
  payload?: any
  userAgent?: string
}

export const logIllegalRequest = async (payload: IllegalRequestLog) => {
  try {
    const { default: IllegalRequest } = await import('@/schema/illegalRequest')
    const record = {
      ip: payload.ip || '',
      method: payload.method || '',
      path: payload.path || '',
      statusCode: payload.statusCode ?? null,
      level: payload.level || 'warn',
      reason: payload.reason || '',
      headers: payload.headers ? JSON.stringify(payload.headers).slice(0, 2000) : null,
      payload: payload.payload ? JSON.stringify(payload.payload).slice(0, 4000) : null,
      userAgent: payload.userAgent || ''
    }
    await IllegalRequest.create(record as any)
  } catch (e: any) {
    error(`写入非法请求日志失败: ${e?.message || e}`)
  }
}
