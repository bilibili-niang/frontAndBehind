/**
 * 网盘分享链接有效性检测器（纯函数模块，不依赖数据库）
 *
 * 从 .temp/check-pan-link.ts demo 移植，2026-08-27 已实测校准：
 * - 夸克走网页端公开 token 接口（无需登录），判定最可靠，还能拿到分享标题
 * - 百度/蓝奏/迅雷/115/123 依赖分享页服务端文案；百度压缩响应会导致 undici
 *   解压失败，统一 accept-encoding: identity 规避
 * - 阿里分享页为纯前端渲染骨架，Node 侧无法解析，如实返回 ERROR/未知
 * - 风控/安全验证页（如百度安全验证）归 ERROR 而非 INVALID，避免误杀
 */

import { detectPlatform, LINK_STATUS, type LinkStatus } from '@/config/shareEnums'

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const TIMEOUT_MS = 12_000

export interface LinkCheckResult {
  /** 客观探测结果，直接写入 share.linkStatus */
  linkStatus: LinkStatus
  /** 判定依据原文，写入 share.linkCheckReason，排查误判用 */
  reason: string
  /** 抓到的分享标题（"实际内容"证据），尽力而为可能为 null */
  title: string | null
  httpStatus: number | null
  /** 重定向后的最终 URL（识别"302 跳首页/错误页"类失效） */
  finalUrl: string | null
  /** 抓取到的 HTML 长度（过小通常意味着纯前端渲染骨架或错误页） */
  htmlLength: number
  elapsedMs: number
}

interface PlatformRule {
  /** 命中 → 资源失效 */
  invalidTexts: string[]
  /** 命中 → 资源有效（如提取码页 = 分享存在） */
  validTexts: string[]
  /** 命中 → 触发风控/安全验证，无法判定 */
  riskTexts: string[]
  /** 可选 API 探测（HTML 之前优先执行），返回 null 表示探测不可用、回落 HTML */
  apiVerify?: (url: string) => Promise<Pick<LinkCheckResult, 'linkStatus' | 'reason' | 'title'> | null>
}

/** 平台规则表：文案匹配基于各网盘分享页公开 HTML，平台改版后可能漂移 */
const RULES: Partial<Record<string, PlatformRule>> = {
  QUARK: {
    invalidTexts: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '审核未通过', '分享链接错误'],
    validTexts: [],
    riskTexts: [],
    apiVerify: quarkApiVerify,
  },
  BAIDU: {
    invalidTexts: [
      '分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '链接不存在',
      '分享不存在', '内容违规', '涉及侵权', '此链接分享内容因涉嫌违规',
    ],
    validTexts: ['输入提取码', '百度网盘-分享', '分享文件'],
    riskTexts: ['百度安全验证', '安全验证'],
  },
  ALIYUN: {
    invalidTexts: ['分享已失效', '分享不存在', '链接已取消', '分享已取消', '不存在或已失效', '审核未通过', '违规'],
    validTexts: [],
    riskTexts: [],
  },
  XUNLEI: {
    invalidTexts: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '分享不存在或已失效'],
    validTexts: [],
    riskTexts: [],
  },
  PAN_115: {
    invalidTexts: ['分享不存在', '链接已失效', '分享已取消', '分享已过期'],
    validTexts: ['访问码'],
    riskTexts: [],
  },
  PAN_123: {
    invalidTexts: ['分享不存在', '分享已取消', '链接已失效', '分享已过期'],
    validTexts: [],
    riskTexts: [],
  },
  LANZOU: {
    invalidTexts: ['文件取消分享了', '文件不存在', '链接错误', 'page is not exist', '页面不存在', '文件已删除'],
    validTexts: [],
    riskTexts: [],
  },
}

// ---------- HTTP 基础 ----------

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, {
      redirect: 'follow',
      ...init,
      signal: controller.signal,
      headers: {
        'user-agent': DESKTOP_UA,
        'accept-language': 'zh-CN,zh;q=0.9',
        // 百度等平台的压缩响应会导致 undici 解压失败（incorrect header check），统一禁用压缩
        'accept-encoding': 'identity',
        ...(init.headers as Record<string, string> | undefined),
      },
    })
  } finally {
    clearTimeout(timer)
  }
}

async function fetchHtml(url: string): Promise<{ status: number; finalUrl: string; html: string }> {
  const res = await fetchWithTimeout(url, { headers: { accept: 'text/html,application/xhtml+xml' } })
  return { status: res.status, finalUrl: res.url, html: await res.text() }
}

function extractTitle(html: string): string | null {
  const m = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)
  return m ? m[1].trim() : null
}

// ---------- 夸克 API 探测（网页端公开接口，无需登录） ----------

async function quarkApiVerify(url: string): Promise<Pick<LinkCheckResult, 'linkStatus' | 'reason' | 'title'> | null> {
  const pwdId = url.match(/\/s\/([a-zA-Z0-9_-]{6,})/)?.[1]
  if (!pwdId) return null
  try {
    const tokenRes = await fetchWithTimeout(
      'https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', referer: 'https://pan.quark.cn/' },
        body: JSON.stringify({ pwd_id: pwdId, passcode: '' }),
      },
    )
    const tokenJson: any = await tokenRes.json()
    if (tokenJson?.code !== 0) {
      return { linkStatus: LINK_STATUS.INVALID, reason: `夸克接口: ${tokenJson?.message || `错误码 ${tokenJson?.code}`}`, title: null }
    }
    // token 通过说明分享存在；detail 为 GET（POST 会 405），_fetch_share=1 才返回 share 元信息
    const stoken: string = tokenJson.data?.stoken || ''
    let title: string | null = null
    try {
      const detailUrl = new URL('https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail')
      detailUrl.searchParams.set('pr', 'ucpro')
      detailUrl.searchParams.set('fr', 'pc')
      detailUrl.searchParams.set('pwd_id', pwdId)
      detailUrl.searchParams.set('stoken', stoken)
      detailUrl.searchParams.set('pdir_fid', '0')
      detailUrl.searchParams.set('_page', '1')
      detailUrl.searchParams.set('_size', '5')
      detailUrl.searchParams.set('_fetch_banner', '0')
      detailUrl.searchParams.set('_fetch_share', '1')
      detailUrl.searchParams.set('_fetch_total', '1')
      detailUrl.searchParams.set('_sort', 'file_type:asc,file_name:asc')
      const detailRes = await fetchWithTimeout(detailUrl.toString(), {
        headers: { referer: 'https://pan.quark.cn/' },
      })
      const detailJson: any = await detailRes.json()
      title = detailJson?.data?.share?.title || null
      const fileNames: string[] = (detailJson?.data?.list || []).map((f: any) => f.file_name).filter(Boolean)
      if (!title && fileNames.length) title = fileNames.slice(0, 3).join(' / ')
    } catch {
      // detail 失败不影响"分享存在"的判定
    }
    return { linkStatus: LINK_STATUS.VALID, reason: '夸克接口返回 stoken，分享存在', title }
  } catch {
    return null // 网络不通等，回落 HTML 检测
  }
}

// ---------- 主判定流程 ----------

function matchFirst(text: string, keywords: string[]): string | null {
  return keywords.find(k => text.includes(k)) || null
}

export async function verifyPanLink(url: string): Promise<LinkCheckResult> {
  const startedAt = Date.now()
  const platform = detectPlatform(url)
  const rule = RULES[platform]
  const base = {
    title: null as string | null,
    httpStatus: null as number | null,
    finalUrl: null as string | null,
    htmlLength: 0
  }

  // 1. 平台专属 API 探测（目前仅夸克）
  if (rule?.apiVerify) {
    const apiResult = await rule.apiVerify(url)
    if (apiResult) {
      // apiResult 放后面：API 探测拿到的 title 不能被 base 的 null 覆盖
      return { ...base, ...apiResult, elapsedMs: Date.now() - startedAt }
    }
  }

  // 2. HTML 内容检测
  let html = ''
  try {
    const page = await fetchHtml(url)
    base.httpStatus = page.status
    base.finalUrl = page.finalUrl
    base.htmlLength = page.html.length
    html = page.html
    if (page.status === 404 || page.status === 410) {
      return { ...base, linkStatus: LINK_STATUS.INVALID, reason: `HTTP ${page.status}`, elapsedMs: Date.now() - startedAt }
    }
  } catch (err: any) {
    return {
      ...base,
      linkStatus: LINK_STATUS.ERROR,
      reason: err?.name === 'AbortError' ? `请求超时(${TIMEOUT_MS / 1000}s)` : `网络错误: ${err?.message || err}`,
      elapsedMs: Date.now() - startedAt,
    }
  }

  const title = extractTitle(html)

  // 2.1 风控/验证页 → 无法判定（不能当失效处理）
  const risk = rule ? matchFirst(html, rule.riskTexts) : null
  if (risk) {
    return { ...base, title, linkStatus: LINK_STATUS.ERROR, reason: `触发风控/验证页（命中文案「${risk}」）`, elapsedMs: Date.now() - startedAt }
  }

  // 2.2 失效文案
  const invalid = rule ? matchFirst(html, rule.invalidTexts) : null
  if (invalid) {
    return { ...base, title, linkStatus: LINK_STATUS.INVALID, reason: `命中失效文案「${invalid}」`, elapsedMs: Date.now() - startedAt }
  }

  // 2.3 有效特征（提取码页 = 分享存在；仅对配了 validTexts 的平台生效）
  const valid = rule ? matchFirst(html, rule.validTexts) || matchFirst(title || '', rule.validTexts) : null
  if (valid) {
    return { ...base, title, linkStatus: LINK_STATUS.VALID, reason: `命中有效特征「${valid}」`, elapsedMs: Date.now() - startedAt }
  }

  // 2.4 兜底
  const hint = rule
    ? '页面无特征文案（可能为纯前端渲染），建议人工核验'
    : '该平台未适配内容解析，仅凭 HTTP 状态无法判定'
  return { ...base, title, linkStatus: LINK_STATUS.ERROR, reason: hint, elapsedMs: Date.now() - startedAt }
}
