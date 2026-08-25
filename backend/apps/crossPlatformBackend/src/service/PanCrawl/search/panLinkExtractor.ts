import { createHash } from 'node:crypto'
import { detectPlatform, type SharePlatform } from '@/config/shareEnums'
import type { PanLinkCandidate, SearchResult } from './types'

const PAN_URL = /https?:\/\/[^\s<>"']+/gi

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
      const platform = detectPlatform(normalized)
      if (platform === 'OTHER') continue
      seen.add(normalized)
      links.push({ url: normalized, source: candidate.source, searchTitle: result.title })
    }
  }
  return links
}

export const getPanPlatform = (url: string): SharePlatform => detectPlatform(url)
export const getUrlHash = (url: string) => createHash('sha256').update(url).digest('hex')
