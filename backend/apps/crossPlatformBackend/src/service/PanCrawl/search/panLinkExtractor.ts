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
  // 115网盘：https://115.com/s/xxxxxx
  PAN_115: /^https?:\/\/(?:www\.)?115\.com\/s\/[a-zA-Z0-9_-]{6,}/,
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

export const normalizePanUrl = (value: string) => {
  try {
    const url = new URL(value.trim().replace(/[),.;!?]+$/g, ''))
    if (!['http:', 'https:'].includes(url.protocol)) return null
    url.hash = ''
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
      ...collectTextUrls(`${result.title} ${result.snippet}`).map(value => ({ value, source: 'search_text' as const }))
    ]

    for (const candidate of candidates) {
      const normalized = normalizePanUrl(candidate.value)
      if (!normalized || seen.has(normalized)) continue

      // 验证是否为有效的网盘分享链接
      if (!isValidPanShareUrl(normalized)) continue

      const platform = detectPlatform(normalized)
      seen.add(normalized)
      links.push({ url: normalized, source: candidate.source, searchTitle: result.title })
    }
  }

  return links
}

export const getPanPlatform = (url: string): SharePlatform => detectPlatform(url)
export const getUrlHash = (url: string) => createHash('sha256').update(url).digest('hex')
