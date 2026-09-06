import { createHash } from 'node:crypto'
import { detectPlatform, type SharePlatform } from '@/config/shareEnums'
import type { PanLinkCandidate, SearchResult } from './types'

const PAN_URL = /https?:\/\/[^\s<>"']+/gi

/**
 * 网盘分享链接正则匹配规则
 * 只有匹配到有效的分享链接才写入数据库
 */
const PAN_SHARE_PATTERNS: Record<string, RegExp> = {
  // 阿里云盘：https://www.alipan.com/s/xxxxxx（至少6位字符）
  ALIYUN: /^https?:\/\/(?:www\.)?(?:aliyundrive|alipan)\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  // 夸克网盘：https://pan.quark.cn/s/xxxxxx
  QUARK: /^https?:\/\/pan\.quark\.cn\/s\/[a-zA-Z0-9_-]{6,}/,
  // 百度网盘：https://pan.baidu.com/s/xxxxxx
  BAIDU: /^https?:\/\/pan\.baidu\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  // 迅雷网盘：https://pan.xunlei.com/s/xxxxxx
  XUNLEI: /^https?:\/\/pan\.xunlei\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  // 115网盘：https://115.com/s/xxxxxx 或分享短链 https://u.115.com/file/xxxxxx
  PAN_115: /^https?:\/\/(?:www\.)?(?:u\.)?115\.com\/(?:s|file)\/[a-zA-Z0-9_-]{6,}/,
  // 123网盘：https://www.123pan.com/s/xxxxxx
  PAN_123: /^https?:\/\/(?:www\.)?123pan\.com\/s\/[a-zA-Z0-9_-]{6,}/,
  // 蓝奏云：https://lanzou.com/xxxxxx
  LANZOU: /^https?:\/\/lanzou[a-z]*\.com\/[a-zA-Z0-9_-]{6,}/
}

/**
 * 验证 URL 是否为有效的网盘分享链接
 * @param url 待验证的 URL
 * @returns 是否为有效链接
 */
export function isValidPanShareUrl(url: string): boolean {
  if (!url) return false

  // 检查是否匹配任一网盘平台的分享链接格式
  for (const [platform, pattern] of Object.entries(PAN_SHARE_PATTERNS)) {
    if (pattern.test(url)) return true
  }

  return false
}

/**
 * 获取 URL 匹配的网盘平台
 * @param url URL
 * @returns 平台名称，如果不匹配返回 null
 */
export function getMatchedPlatform(url: string): string | null {
  if (!url) return null

  for (const [platform, pattern] of Object.entries(PAN_SHARE_PATTERNS)) {
    if (pattern.test(url)) return platform
  }

  return null
}

const collectTextUrls = (text: string) => {
  const urls: string[] = []
  const matcher = new RegExp(PAN_URL.source, 'gi')
  let match: RegExpExecArray | null
  while ((match = matcher.exec(text))) urls.push(match[0])
  return urls
}

/**
 * 截断 markdown 链接尾巴：二级解析的 snippet 为 markdown 正文，
 * [描述](https://...) 形式会把 "](https://..." 一起吃进 URL（] ( 不在通用 URL 排除集），
 * 真实网盘链接中不含 "]("，出现即截断
 */
export const stripMarkdownUrlTail = (value: string): string => {
  const idx = value.indexOf('](')
  return idx >= 0 ? value.slice(0, idx) : value
}

/**
 * 截断"正文拼接链"：page_html 提链会把"百度：https://pan.baidu.com/..."这类
 * 多链接混排正文连成一条 URL（如 quark.cn/s/xxx%E7%99%BE%E5%BA%A6%EF%BC%9Ahttps://pan.baidu.com/...）。
 * URL 编解码后若含网盘域名/中文冒号分隔的第二个 http，说明首段之后全是残渣，截到首段结束。
 */
export const stripConcatUrlTail = (value: string): string => {
  let decoded = value
  try { decoded = decodeURIComponent(value) } catch { /* 保留原样 */ }
  // 第二个 http 出现点（跳过开头的 http://|https://）
  const secondHttp = decoded.indexOf('http', 8)
  if (secondHttp > 8) {
    // 按解码比例映射回原串位置（百分号编码使两串长度不等），再剥尾部编码残渣
    const cutRaw = Math.round(secondHttp * (value.length / decoded.length))
    return value.slice(0, cutRaw).replace(/%[0-9A-Fa-f]{0,2}$/, '')
  }
  return value
}

/**
 * 论坛防跳转链接剥离：
 * 部分论坛（Discuz 等）把外链包成 https://deadlink.xxx.com/u.115.com/file/yyy 形式，
 * 真实网盘链接嵌在 path 首段。检测到网盘域名嵌套时重组为真实链接，否则原样返回。
 */
const NESTED_PAN_URL =
  /^https?:\/\/[^/]+\/(?:https?:\/\/)?((?:u\.)?115\.com|pan\.quark\.cn|(?:www\.)?alipan\.com|(?:www\.)?aliyundrive\.com|pan\.baidu\.com|pan\.xunlei\.com|(?:www\.)?123pan\.com|lanzou[a-z]*\.com)(\/[^\s<>"']*)/i

export const unwrapNestedPanUrl = (value: string): string => {
  const match = value.trim().match(NESTED_PAN_URL)
  if (!match) return value
  return `https://${match[1]}${match[2]}`
}

/**
 * 从 URL query 中提取常见提取码（pwd / p / password / code）
 * 大小写不敏感；返回首个匹配值
 */
export const extractExtractCodeFromUrl = (value: string): string | null => {
  try {
    const url = new URL(value.trim())
    const candidates = ['pwd', 'p', 'password', 'code']
    for (const key of candidates) {
      const v = url.searchParams.get(key)
      if (v && v.trim()) return v.trim()
    }
    return null
  } catch {
    return null
  }
}

/**
 * 规范化网盘分享 URL：
 * 1. 去除尾部标点
 * 2. 解析失败 / 非 http(s) 返回 null
 * 3. 强制使用 https
 * 4. 剥离 hash 与全部 query 参数（提取码由调用方先取走，避免误丢）
 * 5. 强制根域（去除 pathname 末尾 /）
 *
 * 返回规范化后的字符串。配合 getUrlHash 使用，可保证"同一资源不同 query 变体"映射到同一 hash
 */
export const normalizePanUrl = (value: string): string | null => {
  try {
    const url = new URL(value.trim().replace(/[),.;!?]+$/g, ''))
    if (!['http:', 'https:'].includes(url.protocol)) return null
    url.protocol = 'https:'
    url.hash = ''
    // 清除全部 query：调用方应在传入前通过 extractExtractCodeFromUrl 取走 pwd
    const keys: string[] = []
    url.searchParams.forEach((_, k) => keys.push(k))
    for (const k of keys) url.searchParams.delete(k)
    let path = url.pathname
    if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '')
    url.pathname = path
    return url.toString()
  } catch {
    return null
  }
}

export const extractPanLinks = (results: SearchResult[]): PanLinkCandidate[] => {
  const seen = new Set<string>()
  const links: PanLinkCandidate[] = []

  for (const result of results) {
    const candidates = [
      { value: result.url, source: 'search_url' as const },
      ...collectTextUrls(`${result.title} ${result.snippet}`).map(value => ({ value, source: 'search_text' as const })),
      ...collectTextUrls(result.pageHtml ?? '').map(value => ({ value, source: 'page_html' as const }))
    ]

    for (const candidate of candidates) {
      const normalized = normalizePanUrl(unwrapNestedPanUrl(stripMarkdownUrlTail(stripConcatUrlTail(candidate.value))))
      if (!normalized || seen.has(normalized)) continue

      // 验证是否为有效的网盘分享链接
      if (!isValidPanShareUrl(normalized)) continue

      const platform = detectPlatform(normalized)
      seen.add(normalized)
      // 提取码清洗：真实提取码 4~8 位字母数字；markdown 正文拼进 URL 的残渣
      // （如 pwd=2036](https://pan.ba…）取首个合法段，取不到整条丢弃
      const rawCode = extractExtractCodeFromUrl(candidate.value)
      const validCode = rawCode?.match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null
      links.push({
        url: normalized,
        extractCode: validCode,
        source: candidate.source,
        searchTitle: result.title
      })
    }
  }

  return links
}

export const getPanPlatform = (url: string): SharePlatform => detectPlatform(url)
export const getUrlHash = (url: string) => createHash('sha256').update(url).digest('hex')
