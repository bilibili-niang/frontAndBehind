/**
 * 百度网盘探测器（verify → BDCLND → 分享页 HTML，2026-09-05 真实链接实测）
 *
 * 关键事实（本机实测）：
 * - 带提取码：POST /share/verify?surl=xxx body pwd=xx → errno 0 返回 randsk；
 *   errno -9 = 提取码错误（INVALID）、-12 = 需要提取码（分享存在，可判 VALID）
 * - randsk 作为 BDCLND cookie 请求分享页 → <title> 含真实分享名
 *   （"钢铁森林_免费高速下载|百度网盘-分享无限制"），文件名在 shareView JSON 里
 * - 无码分享直接请求分享页即得 title；title 含"请输入提取码"= 缺码（VALID，分享存在）
 * - 失效形态：无码分享 HTTP 404；违规分享页面含"此链接分享内容因涉嫌违规"等文案
 * - title 后缀 "_免费高速下载|百度网盘-分享无限制" 需剥除
 */

import { LINK_STATUS } from '@/config/shareEnums'
import type { FileTreeNode } from '@/schema/share/Share'
import { DESKTOP_UA, requestWithTimeout } from '@/utils/httpFetch'
import { stripReleaseNoise } from '@/service/Share/TmdbMetaService'
import { sumFileSize } from './shared'
import type { ProberProbeOptions, ProberProbeResult } from './types'

function baiduCleanTitle(pageTitle: string): string {
  return stripReleaseNoise(pageTitle.replace(/_?免费高速下载.*$|_-?百度网盘.*$/, '').trim())
}

export async function baiduProbe(url: string, opts: ProberProbeOptions): Promise<ProberProbeResult> {
  const startedAt = Date.now()
  const fail = (linkStatus: ProberProbeResult['linkStatus'], reason: string): ProberProbeResult => ({
    linkStatus, reason, title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt,
  })
  const surl = url.match(/\/s\/1?([A-Za-z0-9_-]+)/)?.[1]
  if (!surl) return fail(LINK_STATUS.ERROR, '百度链接无法解析 surl')

  const passcode = (opts.extractCode || '').trim()
  let cookie = ''
  if (passcode) {
    const vres = await requestWithTimeout(
      `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`,
      {
        method: 'POST',
        headers: {
          'user-agent': DESKTOP_UA,
          'content-type': 'application/x-www-form-urlencoded',
          referer: `https://pan.baidu.com/s/1${surl}`,
        },
        body: `pwd=${encodeURIComponent(passcode)}`,
      },
      opts.budgetMs,
      opts.fetchImpl || fetch,
    )
    const vj: any = await vres.json().catch(() => null)
    if (!vj) return fail(LINK_STATUS.ERROR, '百度 verify 响应非 JSON')
    if (vj.errno === -9 || vj.errno === -6) return fail(LINK_STATUS.INVALID, '百度接口: 提取码错误')
    if (vj.errno === -12) return fail(LINK_STATUS.VALID, '分享存在（需提取码，未提供）')
    // -20 请求过于频繁 / -62 需要安全验证 → ERROR 不误杀
    if (vj.errno === -20) return fail(LINK_STATUS.ERROR, '百度接口触发频控/安全验证')
    if (vj.errno === 105 || vj.errno === 2 || vj.errno === 4) {
      return fail(LINK_STATUS.INVALID, `百度接口: 分享失效(errno ${vj.errno})`)
    }
    if (vj.errno !== 0) return fail(LINK_STATUS.ERROR, `百度 verify errno=${vj.errno}`)
    cookie = `BDCLND=${vj.randsk}`
  }

  const pageRes = await requestWithTimeout(
    `https://pan.baidu.com/s/1${surl}`,
    { headers: { 'user-agent': DESKTOP_UA, ...(cookie ? { cookie } : {}) }, redirect: 'follow' },
    opts.budgetMs,
    opts.fetchImpl || fetch,
  )
  // 无码失效分享通常直接 HTTP 404（2026-09-06 库内 32 条失效记录实测）
  if (pageRes.status === 404 || pageRes.status === 410) {
    return fail(LINK_STATUS.INVALID, `HTTP ${pageRes.status}`)
  }
  const page = await pageRes.text()
  const pageTitle = page.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() || ''

  if (pageTitle.includes('请输入提取码')) return fail(LINK_STATUS.VALID, '分享存在（需提取码，未提供）')
  // 失效文案分级：title 可宽松匹配（错误页 title 即"百度网盘-链接不存在"）；
  // 正文全文匹配仅限长特异文案，防 JS bundle 内普通字符串误杀
  const invalidTextsInTitle = ['分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '分享不存在', '链接不存在', '此链接分享内容因涉嫌违规', '内容违规']
  const invalidTextsInBody = ['分享的文件已经被取消', '分享的文件已经被删除', '此链接分享内容因涉嫌违规']
  const invalidHit = invalidTextsInTitle.find(t => pageTitle.includes(t)) || invalidTextsInBody.find(t => page.includes(t))
  if (invalidHit) return fail(LINK_STATUS.INVALID, `命中失效文案「${invalidHit}」`)

  const title = baiduCleanTitle(pageTitle) || null
  if (!opts.fetchTree) {
    return { linkStatus: LINK_STATUS.VALID, reason: '百度分享页可达（title 已提取）', title, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }

  // 顶层树：分享页 HTML 内嵌 shareView/file_list JSON（单文件分享可能无列表，title 即文件名）
  const flMatch = page.match(/"file_list":\s*(\[\{.*?\}\])(?=[,}])/)
  let children: FileTreeNode[] = []
  let fileCount: number | null = null
  if (flMatch) {
    try {
      const list = JSON.parse(flMatch[1].replace(/&quot;/g, '"')) as Array<{ server_filename: string; isdir: number; size?: number }>
      children = list.map(f => ({
        name: f.server_filename,
        type: f.isdir === 1 ? ('dir' as const) : ('file' as const),
        ...(f.isdir !== 1 && f.size != null ? { size: Number(f.size) } : {}),
      }))
      fileCount = children.length
    } catch {
      // JSON 解析失败降级：title 仍然有效
    }
  }
  const tree: FileTreeNode | null = { name: title || '分享根目录', type: 'dir', children }
  return {
    linkStatus: LINK_STATUS.VALID,
    reason: '百度分享页 title 提取成功',
    title,
    fileCount,
    tree,
    totalSize: children.length ? sumFileSize([tree]) : null,
    truncated: false,
    elapsedMs: Date.now() - startedAt,
  }
}
