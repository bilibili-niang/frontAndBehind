/**
 * 网页抓取公共工具（2026-09-04 工程化收敛）
 *
 * 此前 fetch+超时样板 / UA / 编码检测 / 标题提取在 pageLinkHarvester 与
 * htmlPageParser 各复制一份（detectCharset 逐行相同），收敛到本模块单一来源。
 * 6 个 search provider 的 fetch 样板留 P2 再收（影响面控制）。
 */

/** 统一桌面 UA（与 Share/LinkCheck 的 panLinkChecker/panShareProber 同版，Chrome/126） */
export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

/** 网页抓取默认请求头（identity 规避 undici 对压缩响应的解压失败，同 panLinkChecker） */
export const HTML_FETCH_HEADERS: Record<string, string> = {
  'user-agent': DESKTOP_UA,
  accept: 'text/html,application/xhtml+xml',
  'accept-language': 'zh-CN,zh;q=0.8',
  'accept-encoding': 'identity'
}

/**
 * 带超时的网页 GET（redirect 跟随；超时 abort）
 * 失败由调用方决定降级策略（本模块不吞错）
 */
export async function fetchWithTimeout(
  url: string,
  timeoutMs: number,
  init: RequestInit = {},
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, {
      redirect: 'follow',
      ...init,
      headers: { ...HTML_FETCH_HEADERS, ...(init.headers as Record<string, string> | undefined) },
      signal: controller.signal
    })
  } finally {
    clearTimeout(timer)
  }
}

/** 检测响应 charset（Content-Type header 优先，回落前 2KB 内 meta 标签），统一小写；默认 utf-8 */
export function detectCharset(contentType: string | null, buf: Uint8Array): string {
  const fromHeader = contentType?.match(/charset=([\w-]+)/i)?.[1]
  if (fromHeader) return fromHeader.toLowerCase()
  const head = new TextDecoder('utf-8', { fatal: false }).decode(buf.slice(0, 2048))
  const fromMeta =
    head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] || head.match(/charset=([\w-]+)/i)?.[1]
  return (fromMeta || 'utf-8').toLowerCase()
}

/** 按 charset 解码响应体（解码失败回落 utf-8，再失败由调用方处理） */
export function decodeBody(buf: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset, { fatal: false }).decode(buf)
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(buf)
  }
}

/** 从 HTML <title> 提取页面标题（截 200 字符，压缩空白） */
export function extractHtmlTitle(html: string): string {
  const m = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)
  return m ? m[1].replace(/\s+/g, ' ').trim() : ''
}
