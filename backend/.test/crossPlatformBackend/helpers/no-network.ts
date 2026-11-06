/**
 * 网络零外呼守卫（方案 §6 企业关键实践）
 *
 * 原则：测试进程禁止一切真实网络外呼——永不因外网波动抖动、永不产生真实副作用（爬虫/邮件/TG）。
 *
 * 打桩对象：globalThis.fetch、http.request（http.get 内部走 request）、https.request、net.connect。
 * 触发时同步抛错，错误信息包含：命中的 API、目标地址、触发用例标记（markNetworkCase 注入）
 * 与调用栈首帧（可直接定位到触发行）。
 *
 * 分层用法（文档 §6）：
 *   - unit 层全部启用：patchNetworkGuard()（默认全拦）；
 *   - http 层对已知无外呼端点启用：patchNetworkGuard({ allowLocal: true })
 *     —— 放行 127.0.0.1/localhost/::1，supertest 本地回环请求不受影响，外网照拦；
 *   - integration 层不涉及（走真实测试库 TCP，守卫不安装）。
 *
 * node --test 每个测试文件是独立子进程，globalThis 打桩不跨文件泄漏；
 * 用例结束后 restoreNetworkGuard() 还原，防止对文件内其他 before 钩子的污染。
 */
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'

interface PatchEntry {
  name: string
  restore: () => void
}

let patchEntries: PatchEntry[] | null = null

/** 当前用例标记：守卫错误信息里引用（node:test 无公开 API 获取当前用例名，由测试在用例首行标注） */
let caseMarker = '（未标注——在用例首行调用 markNetworkCase("用例名") 可在此显示）'

/** 标注当前正在运行的用例名（可选；不标注时错误信息回退展示调用栈首帧） */
export function markNetworkCase(name: string): void {
  caseMarker = name
}

/** allowLocal：放行本地回环（http 层 supertest 需要；unit 层默认全拦） */
export interface NetworkGuardOptions {
  allowLocal?: boolean
  /**
   * 主机白名单（hostname 精确匹配，忽略端口）：受控测试基础设施放行，
   * 如远程测试库 DATABASE_HOST（守卫拦的是业务性外呼——爬虫/邮件/TG/外部 API，不拦测试 DB）。
   */
  allowHosts?: string[]
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0', '[::1]'])

function isLocalHost(host: string | undefined | null): boolean {
  if (!host) {
    return true // 未指定 host（如 unix socket / 默认回环）视为本地
  }
  return LOCAL_HOSTS.has(host.toLowerCase().replace(/^\[|\]$/g, '')) || LOCAL_HOSTS.has(host.toLowerCase())
}

/** 剥离端口取 hostname（'122.51.117.18:23303' → '122.51.117.18'；IPv6 带括号形态已处理） */
function normalizeHostname(host: string | undefined | null): string | undefined {
  if (!host) {
    return undefined
  }
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  const colon = h.lastIndexOf(':')
  if (colon > -1 && /^\d+$/.test(h.slice(colon + 1))) {
    return h.slice(0, colon)
  }
  return h
}

/** 统一放行判断：本地回环（allowLocal）或测试基础设施白名单（allowHosts，按 hostname 匹配） */
function isAllowedTarget(host: string | undefined | null, options: NetworkGuardOptions): boolean {
  if (options.allowLocal && isLocalHost(host)) {
    return true
  }
  const hostname = normalizeHostname(host)
  if (!hostname) {
    return false
  }
  return (options.allowHosts ?? []).some((allowed) => normalizeHostname(allowed) === hostname)
}

/** 从 http.request/https.request 的第一个参数提取 host（string URL 或 options 对象两种形态） */
function describeTarget(api: string, args: unknown[]): string {
  try {
    const first = args[0]
    if (typeof first === 'string') {
      return `${api}(${new URL(first).host})`
    }
    if (first instanceof URL) {
      return `${api}(${first.host})`
    }
    if (first && typeof first === 'object') {
      const opts = first as { host?: string; hostname?: string; port?: number | string; path?: string }
      const host = opts.host ?? opts.hostname ?? 'default'
      return `${api}(${host}${opts.port ? `:${opts.port}` : ''}${opts.path ?? ''})`
    }
  } catch {
    // 描述失败不影响拦截
  }
  return api
}

/** 构造拦截错误：含 API、目标、用例标记与栈首帧 */
function guardError(api: string, target: string, options?: NetworkGuardOptions): Error {
  const stackTop =
    new Error().stack
      ?.split('\n')
      .slice(2)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? '（无堆栈）'
  return new Error(
    [
      `[no-network] 测试进程禁止网络外呼：检测到 ${target}`,
      `触发用例：${caseMarker}`,
      `调用栈首帧：${stackTop}`,
      options?.allowLocal
        ? '提示：当前守卫已放行本地回环，此调用目标是外网地址，请 mock/stub 外呼依赖。'
        : '提示：unit 层守卫默认全拦；如需 supertest 本地请求，请 patchNetworkGuard({ allowLocal: true })。'
    ].join('\n')
  )
}

/** 安装守卫（幂等：重复安装返回已有实例不叠加） */
export function patchNetworkGuard(options: NetworkGuardOptions = {}): void {
  if (patchEntries) {
    return
  }
  const entries: PatchEntry[] = []

  // ---------- fetch ----------
  const originalFetch = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    let host: string | undefined
    if (typeof input === 'string') {
      host = new URL(input).host
    } else if (input instanceof URL) {
      host = input.host
    } else if (input && typeof input === 'object' && 'url' in input) {
      host = new URL((input as Request).url).host
    }
    if (isAllowedTarget(host, options)) {
      return originalFetch(input as RequestInfo, init)
    }
    throw guardError('globalThis.fetch', `globalThis.fetch(${host ?? String(input)})`, options)
  }) as typeof fetch
  entries.push({
    name: 'fetch',
    restore: () => {
      globalThis.fetch = originalFetch
    }
  })

  // ---------- http.request / http.get ----------
  const originalHttpRequest = http.request
  const patchedHttpRequest = ((...args: unknown[]) => {
    const target = describeTarget('http.request', args)
    const host = extractRequestHost(args)
    if (isAllowedTarget(host, options)) {
      return (originalHttpRequest as (...a: unknown[]) => http.ClientRequest)(...args)
    }
    throw guardError('http.request', target, options)
  }) as typeof http.request
  http.request = patchedHttpRequest
  http.get = patchedHttpRequest as typeof http.get
  entries.push({
    name: 'http.request/get',
    restore: () => {
      http.request = originalHttpRequest
      http.get = originalHttpRequest as typeof http.get
    }
  })

  // ---------- https.request / https.get ----------
  const originalHttpsRequest = https.request
  const patchedHttpsRequest = ((...args: unknown[]) => {
    const target = describeTarget('https.request', args)
    const host = extractRequestHost(args)
    if (isAllowedTarget(host, options)) {
      return (originalHttpsRequest as (...a: unknown[]) => http.ClientRequest)(...args)
    }
    throw guardError('https.request', target, options)
  }) as typeof https.request
  https.request = patchedHttpsRequest
  https.get = patchedHttpsRequest as typeof https.get
  entries.push({
    name: 'https.request/get',
    restore: () => {
      https.request = originalHttpsRequest
      https.get = originalHttpsRequest as typeof https.get
    }
  })

  // ---------- net.connect / net.createConnection ----------
  const originalNetConnect = net.connect
  const patchedNetConnect = ((...args: unknown[]) => {
    const opts = extractNetOptions(args)
    if (isAllowedTarget(opts.host, options)) {
      return (originalNetConnect as (...a: unknown[]) => net.Socket)(...args)
    }
    throw guardError(
      'net.connect',
      `net.connect(${opts.host ?? 'pipe'}${opts.port ? `:${opts.port}` : ''})`,
      options
    )
  }) as typeof net.connect
  net.connect = patchedNetConnect
  net.createConnection = patchedNetConnect as typeof net.createConnection
  entries.push({
    name: 'net.connect',
    restore: () => {
      net.connect = originalNetConnect
      net.createConnection = originalNetConnect as typeof net.createConnection
    }
  })

  patchEntries = entries
}

/** 还原守卫（幂等：未安装时为 no-op） */
export function restoreNetworkGuard(): void {
  if (!patchEntries) {
    return
  }
  for (const entry of patchEntries) {
    entry.restore()
  }
  patchEntries = null
}

/** 从 http(s).request 参数提取 host（options 对象或 URL 字符串） */
function extractRequestHost(args: unknown[]): string | undefined {
  const first = args[0]
  if (typeof first === 'string') {
    try {
      return new URL(first).host
    } catch {
      return undefined
    }
  }
  if (first instanceof URL) {
    return first.host
  }
  if (first && typeof first === 'object') {
    const opts = first as { host?: string; hostname?: string }
    return opts.host ?? opts.hostname
  }
  return undefined
}

/** 从 net.connect 参数提取 { host, port }（支持 (options) / (port, host) / (path) 形态） */
function extractNetOptions(args: unknown[]): { host?: string; port?: number } {
  const first = args[0]
  if (typeof first === 'number') {
    return { port: first, host: (args[1] as string) ?? '127.0.0.1' }
  }
  if (typeof first === 'string') {
    return { host: first } // unix socket path
  }
  if (first && typeof first === 'object') {
    const opts = first as { host?: string; port?: number }
    return { host: opts.host, port: opts.port }
  }
  return {}
}
