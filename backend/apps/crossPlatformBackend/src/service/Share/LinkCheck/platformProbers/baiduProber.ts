/**
 * 百度网盘探测器（verify → BDCLND → 分享页 → /share/list 递归建树）
 *
 * 2026-09-08 重构：移植 .temp/baidu-tree-demo/（2026-09-03 实测验证）的递归链路，
 * 修复旧实现"只抓分享页 HTML 内嵌 file_list 顶层一层、子目录永不展开"的问题。
 *
 * 链路（demo step1→step3 + backfill 186 条实测）：
 * - 带提取码：GET /share/init（拿 BAIDUID 基础 cookie）→ POST /share/verify?pwd=
 *   → errno 0 得 randsk（BDCLND cookie）；-9/-6 码错 INVALID；-12 需码（VALID）；
 *   -20/-62 频控/安全验证 ERROR 不误杀；105/2/4 分享失效 INVALID
 * - 列目录凭据：分享页 HTML 内嵌 yunData 的 shareid + share_uk
 * - 递归：GET /share/list?shareid=&uk=&dir=路径&page=1&num=100&root=1（根），
 *   isdir=1 的条目用其 path 作下层 dir 继续列，直到自然到底
 * - 无码分享直接 GET 分享页即可直出内容页（含 shareid/uk）
 *
 * 约束（对齐夸克/阿里语义，常量见 probeLimits.ts）：
 * - maxDepth 100（2026-09-08 用户决策：递归到底）；真正兜底是 maxEntries(2000) + budgetMs(30s)，
 *   超限如实标 truncated=true，fileCount 语义 = 树内实际条目数
 * - errno=-21 列表处罚态（实测约 15%）：链接保持 VALID 不误杀，树置 null 写明原因
 * - 防爬混淆名（"浴y血x黑h帮b"）是平台侧文件名，原样保留交由 titleMatcher 清洗
 *
 * 失效判定（沿用旧实现实测结论）：
 * - 无码失效分享 HTTP 404/410；title/正文命中失效文案 INVALID
 * - title 含"请输入提取码"= 缺码（VALID，分享存在）
 * - title 后缀 "_免费高速下载|百度网盘-分享无限制" 需剥除
 */

import { LINK_STATUS } from '@/config/shareEnums'
import type { FileTreeNode } from '@/schema/share/Share'
import { DESKTOP_UA, requestWithTimeout } from '@/utils/httpFetch'
import { stripReleaseNoise } from '@/service/Share/TmdbMetaService'
import { sumFileSize } from './shared'
import type { ProberProbeOptions, ProberProbeResult } from './types'

/** 每分享独立 cookie 会话：Node fetch 不自动管 cookie，全程收发 set-cookie */
class BaiduCookieJar {
  private store = new Map<string, string>()
  collect(res: Response) {
    for (const sc of (res.headers as any).getSetCookie?.() || []) {
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) {
        const name = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        // 空值 cookie 不入库：302 链上会下发 PANPSC=（空），带着它 verify 会 errno=2（2026-09-08 实测）
        if (!value) {
          this.store.delete(name)
          continue
        }
        this.store.set(name, value)
      }
    }
  }
  header(): string {
    return [...this.store.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
  }
  /** 跨会话注入单条 cookie（如把 verify 会话的 BDCLND 搬回主会话） */
  set(name: string, value: string) {
    this.store.set(name, value)
  }
  /** 整体接管另一会话的全部 cookie（verify 成功后切换到该会话） */
  adopt(other: BaiduCookieJar) {
    for (const [k, v] of other.store.entries()) this.store.set(k, v)
  }
  get(name: string): string | undefined {
    return this.store.get(name)
  }
}

/** surl 提取：/s/1abc123 → abc123（短链开头 1 是固定前缀不是数据） */
function extractSurl(url: string): string | null {
  return url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/)?.[1] || null
}

function baiduCleanTitle(pageTitle: string): string {
  return stripReleaseNoise(pageTitle.replace(/_?免费高速下载.*$|_-?百度网盘.*$/, '').trim())
}

/** 递归建树上下文（约束同夸克/阿里，深度上限按用户决策放宽） */
interface BaiduTreeContext {
  jar: BaiduCookieJar
  shareid: string
  uk: string
  referer: string
  fetchImpl: typeof fetch
  deadline: number
  intervalMs: number
  maxDepth: number
  maxEntries: number
  pageSize: number
  entryCount: number
  truncated: boolean
}

/** 带 jar 的 GET；预算内限时；网络错误抛出由上层归 ERROR */
async function jarGet(ctx: BaiduTreeContext, url: string, timeoutMs: number): Promise<Response> {
  const remaining = ctx.deadline - Date.now()
  if (remaining < 1500) throw new Error('探测预算耗尽')
  const res = await requestWithTimeout(
    url,
    {
      headers: {
        'user-agent': DESKTOP_UA,
        'accept-language': 'zh-CN,zh;q=0.9',
        accept: 'application/json',
        // ⚠️ referer 必须写进 headers：RequestInit 顶层 referer 会被 undici 丢弃，
        // 百度接口缺 Referer 一律回 errno=2（伪"分享失效"，2026-09-08 实测归因）
        referer: ctx.referer,
        ...(ctx.jar.header() ? { cookie: ctx.jar.header() } : {}),
      },
    } as RequestInit,
    Math.min(timeoutMs, remaining),
    ctx.fetchImpl,
  )
  ctx.jar.collect(res)
  return res
}

/** 列指定目录一层（含分页）；非 0 errno 抛错由调用方决定降级策略 */
async function baiduListDir(ctx: BaiduTreeContext, dir: string, page: number): Promise<{ list: any[]; title: string | null }> {
  const isRoot = dir === '/'
  const u =
    `https://pan.baidu.com/share/list?shareid=${ctx.shareid}&uk=${ctx.uk}` +
    `&page=${page}&num=${ctx.pageSize}&dir=${encodeURIComponent(dir)}${isRoot ? '&root=1' : ''}`
  const res = await jarGet(ctx, u, 8000)
  const data: any = await res.json().catch(() => null)
  if (!data || data.errno !== 0 || !Array.isArray(data.list)) {
    const err = new Error(`listDir(${dir}) errno=${data?.errno ?? '非JSON'}`) as Error & { errno?: number }
    err.errno = data?.errno
    throw err
  }
  // /share/list 的 title 末段是真实资源名（比页面 title 可信）
  const title = typeof data.title === 'string' && data.title ? data.title : null
  return { list: data.list, title }
}

/** isdir=1 的条目用其 path 递归向下，直到自然到底（深度/条目/预算超限标 truncated） */
async function baiduBuildNode(ctx: BaiduTreeContext, dir: string, depth: number): Promise<{ nodes: FileTreeNode[]; dirTitle: string | null }> {
  const nodes: FileTreeNode[] = []
  let dirTitle: string | null = null
  let page = 1
  for (;;) {
    let list: any[]
    try {
      const r = await baiduListDir(ctx, dir, page)
      list = r.list
      if (!dirTitle) dirTitle = r.title
    } catch (e: any) {
      // 目录列表被拒（-21 处罚态等）：该层置空但不中断整树，truncated 如实标记
      if (depth === 0) throw e // 根层被拒整树不可信，交上层降级
      ctx.truncated = true
      break
    }
    for (const f of list) {
      if (ctx.entryCount >= ctx.maxEntries || Date.now() > ctx.deadline - 1500) {
        ctx.truncated = true
        return { nodes, dirTitle }
      }
      ctx.entryCount += 1
      const name: string = String(f.server_filename || f.filename || '(未命名)')
      const isDir = String(f.isdir) === '1'
      if (isDir) {
        if (depth < ctx.maxDepth) {
          await sleep(ctx.intervalMs)
          const sub = await baiduBuildNode(ctx, String(f.path || `${dir}/${name}`.replace(/\/+$/, '')), depth + 1)
          nodes.push({ name, type: 'dir', children: sub.nodes })
          if (sub.dirTitle && depth === 0) dirTitle = sub.dirTitle
        } else {
          ctx.truncated = true // 深度到顶未展开（maxDepth 足够大时不应发生）
          nodes.push({ name, type: 'dir' })
        }
      } else {
        const size = Number(f.size)
        nodes.push({ name, type: 'file', ...(Number.isFinite(size) && size > 0 ? { size } : {}) })
      }
    }
    // 分页终止：条目数 < num 说明到底了（/share/list 无 total 字段）
    if (list.length < ctx.pageSize) break
    page += 1
    await sleep(ctx.intervalMs)
  }
  return { nodes, dirTitle }
}

export async function baiduProbe(url: string, opts: ProberProbeOptions): Promise<ProberProbeResult> {
  const startedAt = Date.now()
  // 约束（maxDepth 100 递归到底 / maxEntries 2000 / budget 30s）由分发层统一注入（probeLimits.ts）
  const fail = (linkStatus: ProberProbeResult['linkStatus'], reason: string): ProberProbeResult => ({
    linkStatus, reason, title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt,
  })
  const surl = extractSurl(url)
  if (!surl) return fail(LINK_STATUS.ERROR, '百度链接无法解析 surl')

  const jar = new BaiduCookieJar()
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
  const passcode = (opts.extractCode || '').trim()

  // ① 先摸一次分享页（无码直出内容页；有码 302 到 init 页）
  const firstRes = await requestWithTimeout(
    url,
    { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' },
    opts.budgetMs,
    opts.fetchImpl || fetch,
  )
  jar.collect(firstRes)
  if (firstRes.status === 404 || firstRes.status === 410) {
    return fail(LINK_STATUS.INVALID, `HTTP ${firstRes.status}`)
  }
  let html = await firstRes.text()

  // ② 需提取码：用全新会话走 init → verify 换 BDCLND，再重取内容页。
  //    关键（2026-09-08 归因实测）：复用第①步 302 链收下的 cookie 会触发 verify errno=2
  //    （重放原请求都成功，仅先带该会话 cookie 才失败，百度按会话行为风控）；
  //    09-03 demo backfill 的成功链路 = 干净会话 init → verify，这里对齐
  if (/share\/init|请输入提取码|输入提取码/.test(firstRes.url + html.slice(0, 2000))) {
    if (!passcode) return fail(LINK_STATUS.VALID, '分享存在（需提取码，未提供）')
    const verifyJar = new BaiduCookieJar()
    try {
      const initRes = await requestWithTimeout(initUrl, { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' } }, opts.budgetMs, opts.fetchImpl || fetch)
      verifyJar.collect(initRes)
      await initRes.arrayBuffer()
    } catch { /* init 页失败不阻塞，verify 可能仍可用 */ }
    const vres = await requestWithTimeout(
      `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`,
      {
        method: 'POST',
        headers: {
          'user-agent': DESKTOP_UA,
          'content-type': 'application/x-www-form-urlencoded',
          referer: `https://pan.baidu.com/s/1${surl}`,
          ...(verifyJar.header() ? { cookie: verifyJar.header() } : {}),
        },
        body: `pwd=${encodeURIComponent(passcode)}`,
      },
      opts.budgetMs,
      opts.fetchImpl || fetch,
    )
    verifyJar.collect(vres)
    const vj: any = await vres.json().catch(() => null)
    if (!vj) return fail(LINK_STATUS.ERROR, '百度 verify 响应非 JSON')
    if (vj.errno === -9 || vj.errno === -6) return fail(LINK_STATUS.INVALID, '百度接口: 提取码错误')
    // -20 请求过于频繁 / -62 需要安全验证 → ERROR 不误杀
    if (vj.errno === -20 || vj.errno === -62) return fail(LINK_STATUS.ERROR, '百度接口触发频控/安全验证')
    if (vj.errno === 105 || vj.errno === 2 || vj.errno === 4) {
      return fail(LINK_STATUS.INVALID, `百度接口: 分享失效(errno ${vj.errno})`)
    }
    if (vj.errno !== 0 || !verifyJar.get('BDCLND')) return fail(LINK_STATUS.ERROR, `百度 verify errno=${vj.errno}`)

    // 内容页重取：整体切到 verify 会话（demo backfill 同构：init→verify→内容页→list 全程同一 jar；
    // 混搭"主 jar + BDCLND"会拿到 JS 骨架页，页面缺 shareid/uk，2026-09-08 实测 2/10）
    await new Promise(r => setTimeout(r, 300))
    jar.adopt(verifyJar)
    const pageRes = await requestWithTimeout(
      url,
      { headers: { 'user-agent': DESKTOP_UA, ...(jar.header() ? { cookie: jar.header() } : {}) }, redirect: 'follow' },
      opts.budgetMs,
      opts.fetchImpl || fetch,
    )
    jar.collect(pageRes)
    if (pageRes.status === 404 || pageRes.status === 410) return fail(LINK_STATUS.INVALID, `HTTP ${pageRes.status}`)
    html = await pageRes.text()
  }

  // ③ 失效文案分级判定（title 宽松；正文仅长特异文案，防 JS bundle 普通字符串误杀）
  const pageTitle = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() || ''
  const invalidTextsInTitle = ['分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '分享不存在', '链接不存在', '此链接分享内容因涉嫌违规', '内容违规']
  const invalidTextsInBody = ['分享的文件已经被取消', '分享的文件已经被删除', '此链接分享内容因涉嫌违规']
  const invalidHit = invalidTextsInTitle.find(t => pageTitle.includes(t)) || invalidTextsInBody.find(t => html.includes(t))
  if (invalidHit) return fail(LINK_STATUS.INVALID, `命中失效文案「${invalidHit}」`)
  if (/wappass|百度安全验证/.test(html)) return fail(LINK_STATUS.ERROR, '触发安全验证，无法判定')

  const title = baiduCleanTitle(pageTitle) || null

  // ④ 列目录凭据（yunData 内嵌字段，demo step2 验证）
  let shareid = html.match(/shareid:"([^"]+)"/)?.[1]
  let uk = html.match(/share_uk:"([^"]+)"/)?.[1]
  // 百度分享页 SSR 间歇波动：同一链接时而返回完整页时而 JS 骨架页（无 shareid/uk，
  // 2026-09-08 实测同链三测两稳一降）。间隔后重取一次，命中完整页即可建树
  if ((!shareid || !uk) && opts.fetchTree) {
    await new Promise(r => setTimeout(r, 1200))
    try {
      const retryRes = await requestWithTimeout(
        url,
        { headers: { 'user-agent': DESKTOP_UA, ...(jar.header() ? { cookie: jar.header() } : {}) }, redirect: 'follow' },
        opts.budgetMs,
        opts.fetchImpl || fetch,
      )
      jar.collect(retryRes)
      if (retryRes.ok) {
        const retryHtml = await retryRes.text()
        const retryTitle = retryHtml.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() || ''
        const retryInvalid = invalidTextsInBody.find(t => retryHtml.includes(t))
        if (!retryInvalid && !retryTitle.includes('请输入提取码')) {
          html = retryHtml
          shareid = retryHtml.match(/shareid:"([^"]+)"/)?.[1]
          uk = retryHtml.match(/share_uk:"([^"]+)"/)?.[1]
        }
      }
    } catch { /* 骨架页重试失败走原降级 */ }
  }
  if (!shareid || !uk) {
    // 无凭据（JS 骨架页等）：链接有效但树拿不到，保持旧行为 VALID + title
    return {
      linkStatus: LINK_STATUS.VALID,
      reason: '百度分享页可达（title 已提取，页面缺 shareid/uk 未建树）',
      title, fileCount: null, tree: null, totalSize: null, truncated: false,
      elapsedMs: Date.now() - startedAt,
    }
  }

  if (!opts.fetchTree) {
    return { linkStatus: LINK_STATUS.VALID, reason: '百度分享页可达（title 已提取）', title, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }

  // ⑤ /share/list 递归建树（demo step3 验证链路）
  const ctx: BaiduTreeContext = {
    jar,
    shareid,
    uk,
    referer: url,
    fetchImpl: opts.fetchImpl || fetch,
    deadline: startedAt + opts.budgetMs,
    intervalMs: opts.requestIntervalMs,
    maxDepth: opts.maxDepth,
    maxEntries: opts.maxEntries,
    pageSize: Math.max(20, Math.min(100, opts.pageSize * 2)),
    entryCount: 0,
    truncated: false,
  }

  let children: FileTreeNode[] | null = null
  let listTitle: string | null = null
  try {
    const root = await baiduBuildNode(ctx, '/', 0)
    children = root.nodes
    listTitle = root.dirTitle
  } catch (e: any) {
    // 根列表被拒（-21 处罚态等）：分享解锁了但列表不可见 → 不误杀，VALID 无树
    return {
      linkStatus: LINK_STATUS.VALID,
      reason: `百度列表被拒未建树（${String(e?.message || e).slice(0, 80)}）`,
      title, fileCount: null, tree: null, totalSize: null, truncated: false,
      elapsedMs: Date.now() - startedAt,
    }
  }

  // 树根名优先 /share/list title 末段（真实资源名，防爬混淆前会带路径层级）
  const realTitle = listTitle?.split('/').filter(Boolean).pop() || title
  const tree: FileTreeNode = { name: realTitle || '分享根目录', type: 'dir', children: children || [] }
  return {
    linkStatus: LINK_STATUS.VALID,
    reason: '百度分享递归建树成功',
    title: realTitle,
    fileCount: ctx.entryCount,
    tree,
    totalSize: ctx.truncated ? null : sumFileSize([tree]),
    truncated: ctx.truncated,
    elapsedMs: Date.now() - startedAt,
  }
}

function sleep(ms: number) {
  return new Promise<void>(r => setTimeout(r, ms))
}

/** verifyBaiduPasscode 的单请求验证结论（语义与 verifyQuarkPasscode 对齐） */
export interface BaiduPasscodeVerifyResult {
  /** ok=无需码即可访问（无码分享直出内容页）或码验证通过 */
  ok: boolean
  /** ok=码对或免码 / wrong-code=码错 / need-code=需码未提供 / invalid=分享失效 / error=网络风控等 */
  kind: 'ok' | 'wrong-code' | 'need-code' | 'invalid' | 'error'
  message: string
  title: string | null
}

/**
 * 轻量取件码验证：摸分享页判定是否需码，需码时走干净会话 init→verify 出结论。
 * passcode 传空 = 诊断模式（只判"需码/免码/失效"），供找回管线先诊断再找码；
 * 与 baiduProbe 的全量探测（验活+建树）分工。errno 判定与 baiduProbe 完全对齐
 */
export async function verifyBaiduPasscode(
  url: string,
  passcode: string,
  opts: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<BaiduPasscodeVerifyResult> {
  const fail = (kind: BaiduPasscodeVerifyResult['kind'], message: string): BaiduPasscodeVerifyResult =>
    ({ ok: false, kind, message, title: null })
  const surl = extractSurl(url)
  if (!surl) return fail('error', '百度链接无法解析 surl')
  const timeoutMs = opts.timeoutMs ?? 10000
  const code = (passcode || '').trim()
  const jar = new BaiduCookieJar()

  try {
    // ① 摸分享页：无码分享 200 直出内容页；需码分享 302 到 init 页
    const firstRes = await requestWithTimeout(
      url,
      { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html,application/xhtml+xml' }, redirect: 'follow' },
      timeoutMs,
      opts.fetchImpl || fetch,
    )
    jar.collect(firstRes)
    if (firstRes.status === 404 || firstRes.status === 410) return fail('invalid', `HTTP ${firstRes.status}`)
    const html = await firstRes.text()
    const pageTitle = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() || ''
    const invalidHit = ['分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '分享不存在', '链接不存在', '此链接分享内容因涉嫌违规']
      .find(t => pageTitle.includes(t) || html.includes(t))
    if (invalidHit) return fail('invalid', `命中失效文案「${invalidHit}」`)
    const needsCode = /share\/init|请输入提取码|输入提取码/.test(firstRes.url + html.slice(0, 2000))
    if (!needsCode) return { ok: true, kind: 'ok', message: '分享无需提取码', title: pageTitle || null }
    if (!code) return { ok: false, kind: 'need-code', message: '分享需要提取码', title: pageTitle || null }

    // ② 需码：干净会话 init → verify（复用 baiduProbe 实测结论：复用 302 链 cookie 会 errno=2）
    const verifyJar = new BaiduCookieJar()
    try {
      const initRes = await requestWithTimeout(
        `https://pan.baidu.com/share/init?surl=${surl}`,
        { headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' } },
        timeoutMs,
        opts.fetchImpl || fetch,
      )
      verifyJar.collect(initRes)
      await initRes.arrayBuffer()
    } catch { /* init 页失败不阻塞，verify 可能仍可用 */ }
    const vres = await requestWithTimeout(
      `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`,
      {
        method: 'POST',
        headers: {
          'user-agent': DESKTOP_UA,
          'content-type': 'application/x-www-form-urlencoded',
          referer: `https://pan.baidu.com/s/1${surl}`,
          ...(verifyJar.header() ? { cookie: verifyJar.header() } : {}),
        },
        body: `pwd=${encodeURIComponent(code)}`,
      },
      timeoutMs,
      opts.fetchImpl || fetch,
    )
    verifyJar.collect(vres)
    const vj: any = await vres.json().catch(() => null)
    if (!vj) return fail('error', '百度 verify 响应非 JSON')
    if (vj.errno === 0 && verifyJar.get('BDCLND')) return { ok: true, kind: 'ok', message: '提取码正确', title: pageTitle || null }
    if (vj.errno === -9 || vj.errno === -6) return fail('wrong-code', '百度接口: 提取码错误')
    if (vj.errno === -12) return fail('need-code', '百度接口: 需要提取码')
    if (vj.errno === -20 || vj.errno === -62) return fail('error', '百度接口触发频控/安全验证')
    if (vj.errno === 105 || vj.errno === 2 || vj.errno === 4) return fail('invalid', `百度接口: 分享失效(errno ${vj.errno})`)
    return fail('error', `百度 verify errno=${vj.errno}`)
  } catch (e: any) {
    return fail('error', String(e?.message || e))
  }
}
