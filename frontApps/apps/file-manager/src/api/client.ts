/**
 * API 客户端
 * 统一封装 HTTP 请求和 Electron IPC 调用
 */

/**
 * 判断是否为开发环境
 */
const isDev = (import.meta as any).env?.DEV

/**
 * API 基础 URL
 * 开发环境使用相对路径(通过 Vite 代理)
 * 生产环境使用完整 URL
 */
const API_BASE_URL = isDev ? '' : ((import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:30999')

import { isElectron } from '../utils/env'

/**
 * 需要跳过日志记录的接口路径
 */
const SKIP_LOG_PATHS = ['/api/dev-error-log', '/api/dev-error-logs']

/**
 * 响应体最大存储大小 (10KB)
 */
const MAX_BODY_SIZE = 10240
const CONSOLE_CAPTURE_ENABLED = (import.meta as any).env?.VITE_ENABLE_DEV_CONSOLE_CAPTURE !== 'false'
const CONSOLE_BATCH_INTERVAL = 500
const CONSOLE_RATE_LIMIT_PER_SEC = 20
const CONSOLE_DEDUP_WINDOW_MS = 2000
const CONSOLE_PAYLOAD_MAX_LENGTH = 2000

let devConsoleCaptureInstalled = false
let devConsoleRecording = false
let consoleBatchTimer: ReturnType<typeof setTimeout> | null = null
let consoleRateWindowStart = 0
let consoleRateCount = 0
const recentConsolePayloadMap = new Map<string, number>()

type DevLogBody = {
  url: string
  method: string
  request_body?: string | null
  response_status: number
  response_body?: string | null
  error_message?: string | null
}

const pendingDevLogs: DevLogBody[] = []

function serializeLogPayload(args: any[]): string {
  try {
    const text = args.map((item) => {
      if (item instanceof Error) {
        return `${item.name}: ${item.message}${item.stack ? `\n${item.stack}` : ''}`
      }

      const itemType = typeof item
      if (itemType === 'string') return item
      if (itemType === 'number' || itemType === 'boolean' || itemType === 'bigint') return String(item)
      if (itemType === 'undefined') return 'undefined'
      if (item === null) return 'null'
      if (itemType === 'function') return `[Function ${(item as Function).name || 'anonymous'}]`

      if (Array.isArray(item)) {
        return `[Array(${item.length})]`
      }

      const ctorName = (item as any)?.constructor?.name || 'Object'
      let keysText = ''
      try {
        const keys = Object.keys(item).slice(0, 5)
        keysText = keys.length ? ` keys:${keys.join(',')}` : ''
      } catch {}
      return `[${ctorName}${keysText}]`
    }).join(' ')

    if (text.length > CONSOLE_PAYLOAD_MAX_LENGTH) {
      return `${text.slice(0, CONSOLE_PAYLOAD_MAX_LENGTH)}...[TRUNCATED]`
    }
    return text
  } catch {
    return '[Unserializable console payload]'
  }
}

function postDevLog(body: DevLogBody) {
  fetch(`${API_BASE_URL}/api/dev-error-log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).catch(() => {})
}

function flushDevLogQueue() {
  if (pendingDevLogs.length === 0) return
  const logs = pendingDevLogs.splice(0, pendingDevLogs.length)
  logs.forEach((item) => postDevLog(item))
}

function enqueueDevLog(body: DevLogBody) {
  pendingDevLogs.push(body)
  if (consoleBatchTimer) return
  consoleBatchTimer = setTimeout(() => {
    consoleBatchTimer = null
    flushDevLogQueue()
  }, CONSOLE_BATCH_INTERVAL)
}

function shouldRecordConsoleLog(method: string, payload: string): boolean {
  const now = Date.now()

  if (now - consoleRateWindowStart >= 1000) {
    consoleRateWindowStart = now
    consoleRateCount = 0
  }
  if (consoleRateCount >= CONSOLE_RATE_LIMIT_PER_SEC) {
    return false
  }

  const key = `${method}|${payload}`
  const previous = recentConsolePayloadMap.get(key)
  if (previous && now - previous < CONSOLE_DEDUP_WINDOW_MS) {
    return false
  }

  recentConsolePayloadMap.set(key, now)
  consoleRateCount += 1

  if (recentConsolePayloadMap.size > 500) {
    for (const [cacheKey, cacheTime] of recentConsolePayloadMap.entries()) {
      if (now - cacheTime > CONSOLE_DEDUP_WINDOW_MS) {
        recentConsolePayloadMap.delete(cacheKey)
      }
    }
  }

  return true
}

/**
 * 开发环境挂载 console 捕获
 */
export function initDevConsoleCapture(): void {
  if (!isDev || !CONSOLE_CAPTURE_ENABLED || devConsoleCaptureInstalled) return
  devConsoleCaptureInstalled = true

  const consoleLevels: Array<'log' | 'info' | 'warn' | 'error' | 'debug'> = ['log', 'info', 'warn', 'error', 'debug']
  const originalConsole: Partial<Record<'log' | 'info' | 'warn' | 'error' | 'debug', (...args: any[]) => void>> = {}

  consoleLevels.forEach((level) => {
    const origin = console[level]
    originalConsole[level] = origin.bind(console)

    console[level] = (...args: any[]) => {
      originalConsole[level]?.(...args)

      if (!devConsoleRecording) {
        return
      }

      const status = level === 'error' ? 500 : level === 'warn' ? 400 : 200
      const payload = serializeLogPayload(args)
      const method = `CONSOLE_${level.toUpperCase()}`

      if (!shouldRecordConsoleLog(method, payload)) {
        return
      }

      enqueueDevLog({
        url: `console://${level}`,
        method,
        request_body: payload,
        response_status: status,
        response_body: null,
        error_message: level === 'error' ? payload : null
      })
    }
  })
}

export function startDevConsoleCapture(): void {
  if (!isDev || !CONSOLE_CAPTURE_ENABLED) return
  if (!devConsoleCaptureInstalled) {
    initDevConsoleCapture()
  }
  devConsoleRecording = true
}

export function stopDevConsoleCapture(): void {
  devConsoleRecording = false
}

export function isDevConsoleCaptureRecording(): boolean {
  return devConsoleRecording
}

/**
 * 开发环境错误日志上报 (fire-and-forget, 不阻塞主流程)
 */
async function recordDevError(
  url: string,
  method: string,
  requestBody: any,
  response: Response
): Promise<void> {
  try {
    let responseBody: string
    try {
      const json = await response.clone().json()
      responseBody = JSON.stringify(json)
    } catch {
      responseBody = await response.clone().text()
    }

    if (responseBody.length > MAX_BODY_SIZE) {
      responseBody = responseBody.substring(0, MAX_BODY_SIZE) + '[...TRUNCATED]'
    }

    postDevLog({
      url,
      method,
      request_body: requestBody ? String(requestBody) : null,
      response_status: response.status,
      response_body: responseBody,
      error_message: `HTTP ${response.status}: ${response.statusText}`
    })
  } catch {
    /** 静默处理, 不影响主流程 */
  }
}

/**
 * HTTP 请求封装
 */
export async function httpRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${path}`
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    ...options
  })

  if (!response.ok) {
    /** 开发环境: 异步上报错误日志 (排除自身接口防止循环) */
    if (isDev && !SKIP_LOG_PATHS.some(p => path.includes(p))) {
      recordDevError(url, options.method || 'GET', options.body, response).catch(() => {})
    }
    throw new Error(`HTTP ${response.status}: ${response.statusText}`)
  }

  return response.json()
}

/**
 * Blob 请求封装
 */
export async function requestBlob(path: string, options: RequestInit = {}): Promise<Blob> {
  const url = `${API_BASE_URL}${path}`
  const response = await fetch(url, {
    ...options
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`)
  }

  return response.blob()
}

/**
 * Electron IPC 调用封装
 */
function electronInvoke<T>(channel: string, ...args: any[]): Promise<T> {
  const electronAPI = (window as any).electronAPI
  if (!electronAPI || !electronAPI[channel]) {
    // console.warn(`[API] Electron API '${channel}' not available, will fallback to HTTP`)
    throw new Error(`ELECTRON_FALLBACK:${channel}`)
  }
  return electronAPI[channel](...args)
}

/**
 * 请求配置接口
 */
export interface RequestConfig {
  path: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  body?: any
  params?: Record<string, string | number | boolean | Array<string | number | boolean> | undefined>
}

/**
 * Electron 配置接口
 */
export interface ElectronConfig {
  channel: string
  args?: any[]
}

/**
 * 统一请求方法
 * 自动判断环境并使用合适的调用方式
 */
export async function request<T>(
  httpConfig: RequestConfig,
  electronConfig?: ElectronConfig
): Promise<T> {
  let url = httpConfig.path
  if (httpConfig.params) {
    const params = new URLSearchParams()
    Object.entries(httpConfig.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        if (Array.isArray(value)) {
          value.forEach((item) => {
            if (item !== undefined && item !== null) {
              params.append(key, String(item))
            }
          })
        } else {
          params.append(key, String(value))
        }
      }
    })
    const queryString = params.toString()
    if (queryString) {
      url += `?${queryString}`
    }
  }

  if (isElectron() && electronConfig) {
    try {
      return await electronInvoke(electronConfig.channel, ...(electronConfig.args || []))
    } catch (error: any) {
      // Electron IPC 通道不存在时，回退到 HTTP 请求
      if (String(error?.message || '').includes('ELECTRON_FALLBACK')) {
        console.warn(`[API] IPC channel '${electronConfig.channel}' not available, falling back to HTTP`)
        return httpRequest(url, {
          method: httpConfig.method || 'GET',
          body: httpConfig.body ? JSON.stringify(httpConfig.body) : undefined
        })
      }
      throw error
    }
  }

  return httpRequest(url, {
    method: httpConfig.method || 'GET',
    body: httpConfig.body ? JSON.stringify(httpConfig.body) : undefined
  })
}
