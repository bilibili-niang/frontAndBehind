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
    }
  },
  categories: {
    trace: { appenders: ['detailLog', 'console'], level: 'trace' },
    debug: { appenders: ['detailLog', 'console'], level: 'debug' },
    info: { appenders: ['normalLog', 'console'], level: 'info' },
    warn: { appenders: ['warnErrorLog', 'console'], level: 'warn' },
    error: { appenders: ['warnErrorLog', 'console'], level: 'error' },
    fatal: { appenders: ['warnErrorLog', 'console'], level: 'fatal' },
    default: { appenders: ['console'], level: 'info' }
  }
})

const traceLogger = log4js.getLogger('trace')
const debugLogger = log4js.getLogger('debug')
const infoLogger = log4js.getLogger('info')
const warnLogger = log4js.getLogger('warn')
const errorLogger = log4js.getLogger('error')
const fatalLogger = log4js.getLogger('fatal')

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

const formatMessage = (message: string, context?: LogContext) => {
  if (context?.ip) return `[IP:${context.ip}] ${message}`
  return message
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

const trace = (e: string, context?: LogContext) => {
  traceLogger.trace(formatMessage(e, context))
  persistIfIllegal('trace', e, context)
}

const debug = (e: string, context?: LogContext) => {
  debugLogger.debug(formatMessage(e, context))
  persistIfIllegal('debug', e, context)
}

const info = (e: string, context?: LogContext) => {
  infoLogger.info(formatMessage(e, context))
  persistIfIllegal('info', e, context)
}

const warn = (e: string, context?: LogContext) => {
  warnLogger.warn(formatMessage(e, context))
  persistIfIllegal('warn', e, context)
}

const error = (e: string, context?: LogContext) => {
  errorLogger.error(formatMessage(e, context))
  persistIfIllegal('error', e, context)
}

const fatal = (e: string, context?: LogContext) => {
  fatalLogger.fatal(formatMessage(e, context))
  persistIfIllegal('fatal', e, context)
}

export {
  trace,
  debug,
  info,
  warn,
  error,
  fatal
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
