/**
 * TG 频道消息页解析（纯函数，无 ORM/网络依赖，供 tgChannelProvider 与单测使用）
 *
 * 页面来源：t.me/s/<channel>（含 ?q= 搜索 / ?before= 翻页），经 CF 反代取回的 HTML。
 * 解析配方与 telegramChannel.job parseChannelPage 同源：data-post 分块 + 消息正文剥标签。
 */
import type { SearchResult } from './types'
import { isValidPanShareUrl } from './panLinkExtractor'

export interface TgMessage {
  id: number
  text: string
}

const STRIP_RULES: Array<[RegExp, string]> = [
  [/<br\s*\/?>/gi, '\n'],
  [/<[^>]+>/g, ''],
  [/&nbsp;/g, ' '],
  [/&amp;/g, '&'],
  [/&lt;/g, '<'],
  [/&gt;/g, '>'],
  [/&quot;/g, '"'],
  [/&#39;/g, "'"]
]

/** 消息页 HTML → 消息列表 */
export function parseChannelMessages(html: string, channel: string): TgMessage[] {
  const blocks = html.split(new RegExp(`data-post="${channel}/(\\d+)"`))
  const messages: TgMessage[] = []
  for (let i = 1; i < blocks.length; i += 2) {
    const id = Number(blocks[i])
    const chunk = blocks[i + 1] ?? ''
    const m = chunk.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)
    if (!m || !Number.isFinite(id)) continue
    // 锚文本形态链接（<a href="网盘URL">夸克</a>）剥标签会丢 URL——剥标签前先抽取正文范围内的 href 拼回文本
    const rawText = m[1]
    const hrefs = [...rawText.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((hm) => hm[1])
    let text = rawText
    for (const [pat, rep] of STRIP_RULES) text = text.replace(pat, rep)
    if (hrefs.length) text += `\n${hrefs.join('\n')}`
    text = text.trim()
    if (text) messages.push({ id, text })
  }
  return messages
}

/** 消息正文 → SearchResult：只保留带网盘分享链接的消息（目录帖/纯文案自然过滤）。
 * 标题门槛与 telegramChannel.job parseResource 同构（2026-10-13：日期目录帖经搜索源入库漏出「2026年10月13日」标题） */
const INVALID_TITLE_RE = /^\d{4}年\d{1,2}月\d{1,2}日?$/
const INVALID_TITLE_WORDS = new Set(['电视剧', '电影', '动漫', '综艺', '短剧', '影视', '剧集', '资源', '合集'])

export function messageToSearchResult(msg: TgMessage, channel: string): SearchResult | null {
  // 判定用网盘 URL 白名单（锚文本形态无「平台前缀:」可依）；正式提链仍由 extractPanLinks 统一做
  const hasPanLink = [...msg.text.matchAll(/https?:\/\/\S+/g)].some((m) => isValidPanShareUrl(m[0]))
  if (!hasPanLink) return null
  const nameLine = msg.text.match(/名称[：:]\s*(.+?)(?:\n|$)/)?.[1]?.trim()
  const title = (nameLine || msg.text.split('\n')[0] || `${channel}#${msg.id}`).slice(0, 120)
  if (INVALID_TITLE_RE.test(title) || INVALID_TITLE_WORDS.has(title)) return null
  return {
    // 链接全部在 pageHtml 里由 extractPanLinks 提取（含 search_text 提码配对）；顶层 url 留空
    title,
    url: '',
    snippet: msg.text.slice(0, 200),
    pageHtml: msg.text
  }
}
