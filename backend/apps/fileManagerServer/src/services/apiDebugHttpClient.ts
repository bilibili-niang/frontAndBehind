import dns from 'node:dns/promises'
import net from 'node:net'

const DEFAULT_TIMEOUT_MS = 30_000
const MAX_TIMEOUT_MS = 60_000
const MAX_REQUEST_BODY_BYTES = 10 * 1024 * 1024
const MAX_RESPONSE_BODY_BYTES = 5 * 1024 * 1024
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'content-length',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade'
])
const SENSITIVE_HEADERS = new Set(['cookie', 'set-cookie', 'proxy-authorization'])

export class ApiDebugError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiDebugError'
    this.status = status
    this.code = code
  }
}

export interface ApiDebugRequest {
  method: string
  url: string
  headers?: Record<string, string>
  cookies?: Record<string, string>
  body?: unknown
  timeoutMs?: number
}

export interface ApiDebugResponse {
  status: number
  statusText: string
  headers: Record<string, string>
  body: string
  contentType: string
  durationMs: number
  sizeBytes: number
  truncated: boolean
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split('.').map(Number)
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false
  const [a, b] = parts
  return a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

function isBlockedIpv6(hostname: string): boolean {
  const normalized = hostname.toLowerCase()
  return normalized === '::1' || normalized === '0:0:0:0:0:0:0:1' || normalized.startsWith('fe80:') || normalized.startsWith('fc') || normalized.startsWith('fd')
}

function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return normalized === 'localhost' || normalized === 'metadata.google.internal' || normalized === '169.254.169.254' || normalized === '100.100.100.200'
}

function getAllowedHosts(): string[] {
  return (process.env.API_DEBUG_ALLOWED_HOSTS || '')
    .split(',')
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)
}

function matchesAllowedHost(hostname: string, allowedHosts: string[]): boolean {
  const normalized = hostname.toLowerCase()
  return allowedHosts.some(allowed => normalized === allowed || normalized.endsWith(`.${allowed}`))
}

async function assertAllowedTarget(urlValue: string): Promise<URL> {
  let target: URL
  try {
    target = new URL(urlValue)
  } catch {
    throw new ApiDebugError(400, 'INVALID_URL', '目标 URL 格式无效')
  }

  if (!['http:', 'https:'].includes(target.protocol)) {
    throw new ApiDebugError(400, 'UNSUPPORTED_PROTOCOL', '仅支持 HTTP 和 HTTPS 请求')
  }

  const hostname = target.hostname.toLowerCase()
  if (isBlockedHostname(hostname) || isBlockedIpv6(hostname) || isPrivateIpv4(hostname) && hostname.startsWith('127.')) {
    throw new ApiDebugError(403, 'BLOCKED_TARGET', '目标地址不允许访问')
  }

  const allowedHosts = getAllowedHosts()
  if (matchesAllowedHost(hostname, allowedHosts)) return target

  const addresses = net.isIP(hostname)
    ? [hostname]
    : await dns.lookup(hostname, { all: true }).then(results => results.map(result => result.address)).catch(() => {
      throw new ApiDebugError(403, 'UNRESOLVED_TARGET', '目标域名无法解析或不在允许范围内')
    })

  if (!addresses.length || addresses.some(address => {
    if (net.isIPv4(address)) return !isPrivateIpv4(address)
    return isBlockedIpv6(address) || !address.toLowerCase().startsWith('fc') && !address.toLowerCase().startsWith('fd')
  })) {
    throw new ApiDebugError(403, 'TARGET_NOT_PRIVATE', '仅允许访问内网目标地址')
  }

  return target
}

function buildHeaders(request: ApiDebugRequest): Headers {
  const headers = new Headers()
  Object.entries(request.headers || {}).forEach(([key, value]) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase()) && !SENSITIVE_HEADERS.has(key.toLowerCase()) && typeof value === 'string') {
      headers.set(key, value)
    }
  })

  const cookies = Object.entries(request.cookies || {})
    .filter(([key, value]) => key && typeof value === 'string')
    .map(([key, value]) => `${key}=${value}`)
  if (cookies.length) headers.set('Cookie', cookies.join('; '))
  return headers
}

function getBody(request: ApiDebugRequest): string | undefined {
  if (request.body === undefined || request.body === null || request.method === 'GET' || request.method === 'HEAD') return undefined
  const body = typeof request.body === 'string' ? request.body : JSON.stringify(request.body)
  if (Buffer.byteLength(body, 'utf8') > MAX_REQUEST_BODY_BYTES) {
    throw new ApiDebugError(413, 'REQUEST_BODY_TOO_LARGE', '请求体超过 10MB 限制')
  }
  return body
}

export async function executeApiDebugRequest(request: ApiDebugRequest): Promise<ApiDebugResponse> {
  const method = String(request.method || '').toUpperCase()
  if (!ALLOWED_METHODS.has(method)) throw new ApiDebugError(400, 'INVALID_METHOD', '请求方法不支持')

  const target = await assertAllowedTarget(request.url)
  const body = getBody({ ...request, method })
  const headers = buildHeaders(request)
  if (body && !headers.has('Content-Type') && typeof request.body !== 'string') headers.set('Content-Type', 'application/json')

  const timeoutMs = Math.min(Math.max(Number(request.timeoutMs) || DEFAULT_TIMEOUT_MS, 1_000), MAX_TIMEOUT_MS)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const startedAt = Date.now()

  try {
    const response = await fetch(target, { method, headers, body, signal: controller.signal, redirect: 'manual' })
    const contentType = response.headers.get('content-type') || ''
    const responseHeaders = Object.fromEntries(response.headers.entries())
    const buffer = Buffer.from(await response.arrayBuffer())
    const truncated = buffer.byteLength > MAX_RESPONSE_BODY_BYTES
    const responseBuffer = truncated ? buffer.subarray(0, MAX_RESPONSE_BODY_BYTES) : buffer
    return {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      body: responseBuffer.toString('utf8'),
      contentType,
      durationMs: Date.now() - startedAt,
      sizeBytes: buffer.byteLength,
      truncated
    }
  } catch (error: any) {
    if (error?.name === 'AbortError') throw new ApiDebugError(504, 'REQUEST_TIMEOUT', `请求超过 ${timeoutMs}ms 未完成`)
    if (error instanceof ApiDebugError) throw error
    throw new ApiDebugError(502, 'TARGET_UNREACHABLE', `目标服务请求失败: ${error?.message || '未知错误'}`)
  } finally {
    clearTimeout(timer)
  }
}
