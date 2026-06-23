/**
 * IndexNow 协议封装
 *
 * 官方文档：https://www.indexnow.org/
 *
 * 协议说明：
 * - Bing / Yandex / Seznam 等搜索引擎联合支持的开放协议
 * - 一次提交，Bing/Yandex/Seznam 都能收到，覆盖度高
 * - key 必须能在 GET https://yourdomain.com/{key}.txt 访问到
 *
 * 速率限制：官方未给硬性 daily quota，建议 10,000/批，同 host 每秒不超过 1 次
 */

const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow'

/** 默认超时 */
const DEFAULT_TIMEOUT_MS = 30_000

/** 单次最大 URL 数（官方建议上限） */
const MAX_URLS_PER_REQUEST = 10_000

/** User-Agent */
const USER_AGENT = 'superutils-seo/1.0'

/** IndexNow 推送结果 */
export interface IndexNowPushResult {
  /** 成功提交的 URL 数（兼容 Service 端） */
  success: number
  /** ok 别名，与 success 含义相同 */
  ok: number
  /** 失败的 URL 数 */
  fail: number
  /** HTTP 状态码 */
  status: number
  /** 错误信息（如果有） */
  message?: string
}

/**
 * 带超时的 fetch（AbortController 实现）
 */
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 提交 URL 到 IndexNow
 *
 * 失败时不抛错，返回结果对象（让调用方决定重试或放弃）。
 *
 * @param key IndexNow key（32 位 hex，与站点上的 {key}.txt 文件内容一致）
 * @param keyLocation key 验证文件 URL（可选但强烈推荐）
 * @param host 站点域名（不带协议，如 example.com）
 * @param urls 要推送的 URL 列表（不超过 10,000）
 * @param timeoutMs 超时毫秒，默认 30000
 * @returns 推送结果
 */
export async function pushToIndexNow(
  key: string,
  keyLocation: string,
  host: string,
  urls: string[],
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<IndexNowPushResult> {
  if (!key) {
    return { success: 0, ok: 0, fail: urls.length, status: 0, message: 'INDEXNOW_KEY is empty' }
  }
  if (!host) {
    return { success: 0, ok: 0, fail: urls.length, status: 0, message: 'host is empty' }
  }
  if (urls.length === 0) {
    return { success: 0, ok: 0, fail: 0, status: 200 }
  }
  if (urls.length > MAX_URLS_PER_REQUEST) {
    return {
      success: 0,
      ok: 0,
      fail: urls.length,
      status: 0,
      message: `too many urls in one request (max ${MAX_URLS_PER_REQUEST})`,
    }
  }

  const body = {
    host,
    key,
    keyLocation: keyLocation || `https://${host}/${key}.txt`,
    urlList: urls,
  }

  try {
    const res = await fetchWithTimeout(
      INDEXNOW_ENDPOINT,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify(body),
      },
      timeoutMs,
    )
    // 200 全部成功，202 部分被接受
    if (res.status === 200 || res.status === 202) {
      return { success: urls.length, ok: urls.length, fail: 0, status: res.status }
    }
    const text = await res.text().catch(() => '')
    return {
      success: 0,
      ok: 0,
      fail: urls.length,
      status: res.status,
      message: text.slice(0, 300),
    }
  } catch (err) {
    return {
      success: 0,
      ok: 0,
      fail: urls.length,
      status: 0,
      message: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * 验证 IndexNow key 文件是否可访问
 * 用于首次接入时检查 keyLocation 是否配置正确
 */
export async function verifyIndexNowKey(keyLocation: string, timeoutMs = 10_000): Promise<boolean> {
  if (!keyLocation) return false
  try {
    const res = await fetchWithTimeout(
      keyLocation,
      { method: 'GET', headers: { 'User-Agent': USER_AGENT } },
      timeoutMs,
    )
    if (!res.ok) return false
    const text = (await res.text()).trim()
    return text.length > 0
  } catch {
    return false
  }
}

/**
 * 生成 32 位 hex 形式的 IndexNow key
 */
export function generateIndexNowKey(): string {
  // 用 crypto.randomBytes 生成 16 字节 → 32 个 hex 字符
  // 兼容 Node 18+ 全局 crypto
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
