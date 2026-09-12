/**
 * 公共 HTTP + 文本提取工具（零第三方依赖）
 *
 * 实测要点（2026-09-12）：
 * - 公司网络下 Node 原生 fetch 可直连目标站（WebFetch 被拒的 51test 带 Chrome UA 也 200）
 * - 瑞文网 / unjs 均为 GBK 编码，必须 TextDecoder('gbk')，按 utf8 解出来是乱码
 * - 带 Chrome UA + Referer 是基本礼仪，同时降低被拒概率
 */

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** 抓取页面并按响应 charset 自动解码，失败返回 null（demo 里单篇失败不中断整体） */
async function fetchHtml(url: string, timeoutMs = 15000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml,*/*', Referer: new URL(url).origin + '/' }
    })
    if (!res.ok) {
      // 405 + sec-captcha 脚本 = 站点 WAF 要求执行 JS 验证（unjs 文章页实测），纯 fetch 过不去
      console.log(`    [fetch] ${res.status} ${url.slice(-40)}`)
      return null
    }
    const buf = Buffer.from(await res.arrayBuffer())
    const head = buf.slice(0, 1200).toString('latin1')
    const charset = (head.match(/charset=["']?([\w-]+)/i) || [])[1] || 'utf-8'
    return /gb/i.test(charset) ? new TextDecoder('gbk').decode(buf) : buf.toString('utf8')
  } catch (e) {
    console.log(`    [fetch] FAIL ${e.name} ${url.slice(-40)}`)
    return null
  }
}

/** 剥标签取纯文本（块级元素保留换行，切题依赖这个结构） */
function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;?/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/[ \t\u3000]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

/**
 * 通用正文提取：遍历所有 <div> 块，取「剥标签后文本最长」的那个。
 * 不依赖每站固定容器 class，对同模板资源站通用（demo 够用；
 * 正式版建议换 readability 类算法或按站点配置容器）。
 */
function extractMainText(html: string): { text: string; container: string } {
  const blocks = [...html.matchAll(/<div[^>]*(?:class|id)="([^"]*)"[^>]*>([\s\S]*?)<\/div>/gi)]
  let best = { text: '', container: '' }
  for (const m of blocks) {
    const text = stripTags(m[2])
    if (text.length > best.text.length) best = { text, container: m[1] }
  }
  // 兜底：没有 <div> 结构就整页剥标签
  if (best.text.length < 100) best = { text: stripTags(html), container: 'body' }
  return best
}

/** 提取页面标题 */
function extractTitle(html: string): string {
  return (html.match(/<title>([^<]*)<\/title>/i)?.[1] || '').split(/[-_｜|]/)[0].trim()
}

export { fetchHtml, stripTags, extractMainText, extractTitle, sleep }
