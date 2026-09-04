/**
 * 网盘分享内容探测器（标题 + 文件树 + 链接状态，一次网络探测三种产出）
 *
 * 与 panLinkChecker.ts 的关系：
 * - panLinkChecker.verifyPanLink 只判链接死活（HTML 文案为主，夸克 API 仅 token）
 * - 本模块做"内容级"探测：真实分享标题、递归目录树、文件数/总大小
 * - 夸克分支复用同一 token/detail 端点（2026-09-03 实测校准），
 *   错误码语义比 panLinkChecker 更细（41007 提取码错误 / 41008 缺提取码）
 *
 * 夸克关键事实（2026-09-03 真实链接实测，来源：可行性 workflow 8 agent 交叉验证）：
 * - token 报 41008（需要提取码）时 data 仍返回 title/file_num → 分享存在，
 *   判 VALID 而非 INVALID（修 panLinkChecker 的误杀）
 * - detail 的 list 条目 dir===true 时其 fid 作下层 pdir_fid 递归
 * - 根可能是单文件夹包裹：list 空 && share.first_file.dir===true 时从 first_file.fid 进
 * - 分页 _page/_size，metadata._total 终止；_sort 固定目录排前保证遍历稳定
 * - 无 cookie 高频会 429，需请求间隔 + 退避
 *
 * 不支持的平台 probeShare 返回 null，调用方回落 verifyPanLink 老链路。
 */

import { LINK_STATUS, detectPlatform, type LinkStatus } from '@/config/shareEnums'
import type { FileTreeNode } from '@/schema/share/Share'
import { detailOnlyLogger } from '@/config/log4j'

// ---------- 类型 ----------

export interface ProbeShareOptions {
  /** 提取码（share 表 extractCode / URL pwd= 捕获值），无则 undefined */
  extractCode?: string | null
  /** 是否递归抓文件树（默认 true；false 则只拿标题+状态，最快） */
  fetchTree?: boolean
  /** 单链接探测总预算 ms（默认 8000，超时截断树并标 truncated） */
  budgetMs?: number
  /** 树递归深度上限（默认 4） */
  maxDepth?: number
  /** 树条目总数上限（默认 500，超出截断） */
  maxEntries?: number
  /** 目录内分页大小（默认 50） */
  pageSize?: number
  /** 同一分享内相邻请求间隔 ms（默认 400，防 429） */
  requestIntervalMs?: number
  /** 测试用 fetch 替身 */
  fetchImpl?: typeof fetch
}

export interface ProbeShareResult {
  /** 直接写 share.linkStatus */
  linkStatus: LinkStatus
  /** 判定依据（写 linkCheckReason 用） */
  reason: string
  /** 平台侧真实分享标题（夸克 share.title 等），尽力而为 */
  title: string | null
  /** 文件+目录总数（平台直出，树截断时以此为准） */
  fileCount: number | null
  /** 目录树根节点；fetchTree=false / 需提取码未提供 / 失败时为 null */
  tree: FileTreeNode | null
  /** 全部文件字节总和；树截断时 null（不可信） */
  totalSize: number | null
  /** 树是否因深度/条目/预算被截断 */
  truncated: boolean
  elapsedMs: number
}

// ---------- HTTP 基础 ----------

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** 夸克专属 429（调用方映射为 ERROR 而非 INVALID） */
class QuarkRateLimitError extends Error {
  constructor() {
    super('夸克接口 HTTP 429 频控')
  }
}

/** 通用探测上下文（预算/限频/树上限），夸克与阿里共用 */
interface BaseProbeContext {
  fetchFn: typeof fetch
  deadline: number
  intervalMs: number
  pageSize: number
  maxDepth: number
  maxEntries: number
  entryCount: number
  truncated: boolean
}

// ---------- 阿里云盘实现（端点/字段 2026-09-03 本机真实链接实测） ----------

const ALIYUN_BASE = 'https://api.alipan.com'
const ALIYUN_HEADERS = {
  'content-type': 'application/json',
  'user-agent': DESKTOP_UA,
  origin: 'https://www.alipan.com',
  referer: 'https://www.alipan.com/',
  'x-canary': 'client=web,app=share,version=v2.3.1',
}

/**
 * 阿里分享错误码语义（实测 + AList/OpenList 驱动源码）：
 * - ShareLink.Cancelled 等失效类 → INVALID
 * - 带码分享未提供码 / 码错误 → token 接口报错，分享本身存在
 */
function aliyunIsInvalidCode(code: string): boolean {
  // NotFound.ShareLink（分享不存在）/ ShareLink.Cancelled（已取消）实测均属失效
  return /cancel|not\s*found|not.*exist|invalid.*share|expired|forbid|deleted/i.test(code)
}
function aliyunIsPwdCode(code: string): boolean {
  return /password/i.test(code)
}

/** 阿里 POST JSON 请求；非 2xx 时尝试解析 body code（阿里错误也走 HTTP 400 + JSON body） */
async function aliyunFetch(path: string, body: Record<string, any>, extraHeaders: Record<string, string> = {}, ctx: BaseProbeContext): Promise<any> {
  const remaining = ctx.deadline - Date.now()
  if (remaining < 1500) throw new Error('探测预算耗尽')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.min(8000, remaining))
  try {
    const res = await ctx.fetchFn(`${ALIYUN_BASE}${path}`, {
      method: 'POST',
      headers: { ...ALIYUN_HEADERS, ...extraHeaders },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (res.status === 429) throw new Error('阿里接口 HTTP 429 频控')
    const json = await res.json().catch(() => null)
    if (!res.ok && !json) throw new Error(`阿里接口 HTTP ${res.status}`)
    return json ?? { __httpStatus: res.status }
  } finally {
    clearTimeout(timer)
  }
}

/** 阿里递归列目录：marker 翻页 + folder 按 file_id 递归 */
async function aliyunListDir(shareToken: string, shareId: string, parentFileId: string, depth: number, ctx: BaseProbeContext): Promise<FileTreeNode[]> {
  const nodes: FileTreeNode[] = []
  let marker = ''
  for (;;) {
    await sleep(ctx.intervalMs)
    const json = await aliyunFetch('/adrive/v3/file/list', {
      share_id: shareId,
      parent_file_id: parentFileId,
      limit: Math.min(200, Math.max(20, ctx.pageSize * 2)),
      marker,
      order_by: 'name',
      order_direction: 'ASC',
    }, { 'x-share-token': shareToken }, ctx)
    if (json?.code) throw new Error(`阿里 list 错误: ${json.code} ${json.message || ''}`)
    const items: any[] = json?.items || []
    for (const it of items) {
      if (ctx.entryCount >= ctx.maxEntries) { ctx.truncated = true; return nodes }
      if (Date.now() > ctx.deadline - 1500) { ctx.truncated = true; return nodes }
      ctx.entryCount += 1
      const isDir = it.type === 'folder'
      const node: FileTreeNode = { name: String(it.name || ''), type: isDir ? 'dir' : 'file' }
      if (!isDir && typeof it.size === 'number') node.size = it.size
      if (isDir && depth < ctx.maxDepth) {
        node.children = await aliyunListDir(shareToken, shareId, String(it.file_id), depth + 1, ctx)
      } else if (isDir) {
        ctx.truncated = true
      }
      nodes.push(node)
    }
    marker = String(json?.next_marker || '')
    if (!marker) break
  }
  return nodes
}

async function aliyunProbe(url: string, opts: Required<Pick<ProbeShareOptions, 'fetchTree' | 'budgetMs' | 'maxDepth' | 'maxEntries' | 'pageSize' | 'requestIntervalMs'>> & ProbeShareOptions): Promise<ProbeShareResult> {
  const startedAt = Date.now()
  // URL 尾部可能带全角句号等编码尾巴（extractPanLinks 历史遗留），decode 后再取 share_id
  const shareId = decodeURIComponent(url).match(/\/s\/([a-zA-Z0-9]+)/)?.[1]
  if (!shareId) {
    return { linkStatus: LINK_STATUS.ERROR, reason: '阿里链接无法解析 share_id', title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }

  const ctx: BaseProbeContext = {
    fetchFn: opts.fetchImpl || fetch,
    deadline: startedAt + opts.budgetMs,
    intervalMs: opts.requestIntervalMs,
    pageSize: opts.pageSize,
    maxDepth: opts.maxDepth,
    maxEntries: opts.maxEntries,
    entryCount: 0,
    truncated: false,
  }

  // ① 匿名分享信息（失效判定 + title/file_count 直出）
  const info = await aliyunFetch('/adrive/v2/share_link/get_share_by_anonymous', { share_id: shareId }, {}, ctx)
  if (info?.code) {
    if (aliyunIsInvalidCode(info.code)) {
      return { linkStatus: LINK_STATUS.INVALID, reason: `阿里接口: ${info.message || info.code}`, title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
    }
    // 未知错误码 → ERROR（不误杀）
    return { linkStatus: LINK_STATUS.ERROR, reason: `阿里接口: ${info.code} ${info.message || ''}`.slice(0, 120), title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }
  const shareTitle = info?.share_title || info?.share_name || null
  const fileCount = info?.file_count !== undefined && info?.file_count !== null ? Number(info.file_count) : null
  const hasPwd = info?.has_pwd === true

  const baseResult = (tree: FileTreeNode | null, totalSize: number | null): ProbeShareResult => ({
    linkStatus: LINK_STATUS.VALID,
    reason: '阿里接口分享存在',
    title: shareTitle ? String(shareTitle) : null,
    fileCount,
    tree,
    totalSize,
    truncated: ctx.truncated,
    elapsedMs: Date.now() - startedAt,
  })

  // 带码分享但未提供提取码 → 分享存在（对齐夸克 41008 语义），title 可判无树
  if (hasPwd && !opts.extractCode) {
    return {
      ...baseResult(null, null),
      reason: `分享存在（需提取码，未提供${shareTitle ? '，标题可判' : ''}）`,
    }
  }

  // ② share_token（有码传 share_pwd）
  const tokenBody: Record<string, any> = { share_id: shareId }
  if (opts.extractCode) tokenBody.share_pwd = opts.extractCode
  const token = await aliyunFetch('/v2/share_link/get_share_token', tokenBody, {}, ctx)
  if (token?.code) {
    if (aliyunIsPwdCode(token.code) && opts.extractCode) {
      return { linkStatus: LINK_STATUS.INVALID, reason: '阿里接口: 提取码错误', title: shareTitle ? String(shareTitle) : null, fileCount, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
    }
    // 其他 token 错误（网络/风控类）→ ERROR
    return { linkStatus: LINK_STATUS.ERROR, reason: `阿里接口: ${token.code} ${token.message || ''}`.slice(0, 120), title: shareTitle ? String(shareTitle) : null, fileCount, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }
  const shareToken: string = token?.share_token || ''
  if (!shareToken) {
    return { linkStatus: LINK_STATUS.ERROR, reason: '阿里接口返回无 share_token', title: shareTitle ? String(shareTitle) : null, fileCount, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }

  if (!opts.fetchTree) return baseResult(null, null)

  // ③ 递归建树
  const children = await aliyunListDir(shareToken, shareId, 'root', 0, ctx)
  const tree: FileTreeNode = { name: String(shareTitle || '分享根目录'), type: 'dir', children }
  return {
    ...baseResult(tree, ctx.truncated ? null : sumFileSize([tree])),
    fileCount: fileCount ?? ctx.entryCount,
  }
}

// ---------- 夸克实现 ----------

interface QuarkProbeContext {
  pwdId: string
  stoken: string
  fetchFn: typeof fetch
  deadline: number
  intervalMs: number
  pageSize: number
  maxDepth: number
  maxEntries: number
  /** 全树累计条目数（含根） */
  entryCount: number
  truncated: boolean
}

async function quarkFetch(
  url: string,
  init: RequestInit,
  ctx: Pick<QuarkProbeContext, 'fetchFn' | 'deadline'>,
): Promise<any> {
  const remaining = ctx.deadline - Date.now()
  if (remaining < 1500) throw new Error('探测预算耗尽')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.min(8000, remaining))
  try {
    const res = await ctx.fetchFn(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'user-agent': DESKTOP_UA,
        'accept-language': 'zh-CN,zh;q=0.9',
        ...(init.headers as Record<string, string> | undefined),
      },
    })
    if (res.status === 429) throw new QuarkRateLimitError()
    if (!res.ok) {
      // 失效分享 token/detail 会直接回 HTTP 404（body 不一定是 JSON）：
      // 尽量解析出 code/message；404 一律构造"分享不存在"，其余状态抛错归 ERROR
      const body = await res.json().catch(() => null)
      if (body && typeof body === 'object' && body.code !== undefined) return body
      if (res.status === 404) return { code: 40404, message: '分享不存在（HTTP 404）' }
      throw new Error(`夸克接口 HTTP ${res.status}`)
    }
    return await res.json()
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 拉取指定目录一层的全部条目（含分页）
 * 返回 { list: 原始条目数组（fid/file_name/dir/size...）， share: 首页响应附带的分享元信息 }（detail 带 _fetch_share=1 时 data.share 直出，无需单独请求）
 */
async function quarkListDir(pdirFid: string, depth: number, ctx: QuarkProbeContext): Promise<{ list: any[]; share: any }> {
  const all: any[] = []
  let share: any = null
  let page = 1
  // 分页终止：metadata._total 或空页（越界页返回 code=0 + 空 list，双保险）
  for (;;) {
    const params = new URLSearchParams()
    params.set('pr', 'ucpro')
    params.set('fr', 'pc')
    params.set('pwd_id', ctx.pwdId)
    params.set('stoken', ctx.stoken)
    params.set('pdir_fid', pdirFid)
    params.set('_page', String(page))
    params.set('_size', String(ctx.pageSize))
    params.set('_fetch_banner', '0')
    params.set('_fetch_share', '1')
    params.set('_fetch_total', '1')
    params.set('_sort', 'file_type:asc,file_name:asc')
    const json = await quarkFetch(`https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?${params}`, { method: 'GET', headers: { referer: 'https://pan.quark.cn/' } }, ctx)
    if (json?.code !== 0) throw new Error(`夸克 detail 错误: ${json?.message || `code ${json?.code}`}`)
    if (!share) share = json?.data?.share || null
    const list: any[] = json?.data?.list || []
    const total = Number(json?.data?.metadata?._total ?? 0)
    all.push(...list)
    if (list.length === 0 || all.length >= total || page >= 50) break
    page += 1
    await sleep(ctx.intervalMs)
  }
  return { list: all, share }
}

/** 原始条目 → FileTreeNode，dir 递归展开（受深度/条目/预算约束） */
async function quarkBuildNode(list: any[], depth: number, ctx: QuarkProbeContext): Promise<FileTreeNode[]> {
  const nodes: FileTreeNode[] = []
  for (const item of list) {
    if (ctx.entryCount >= ctx.maxEntries) {
      ctx.truncated = true
      break
    }
    if (Date.now() > ctx.deadline - 1500) {
      ctx.truncated = true
      break
    }
    ctx.entryCount += 1
    const isDir = item.dir === true
    const node: FileTreeNode = { name: String(item.file_name || ''), type: isDir ? 'dir' : 'file' }
    if (!isDir && typeof item.size === 'number') node.size = item.size
    if (isDir && depth < ctx.maxDepth) {
      await sleep(ctx.intervalMs)
      const sub = await quarkListDir(String(item.fid), depth + 1, ctx)
      node.children = await quarkBuildNode(sub.list, depth + 1, ctx)
    } else if (isDir) {
      ctx.truncated = true // 深度到顶未展开
    }
    nodes.push(node)
  }
  return nodes
}

/** 树内文件 size 累加（全量时可信） */
const sumFileSize = (nodes: FileTreeNode[]): number =>
  nodes.reduce((acc, n) => acc + (n.type === 'file' ? (n.size || 0) : sumFileSize(n.children || [])), 0)

/** 树内文件+目录计数 */
const countEntries = (nodes: FileTreeNode[]): number =>
  nodes.reduce((acc, n) => acc + 1 + countEntries(n.children || []), 0)

async function quarkProbe(url: string, opts: Required<Pick<ProbeShareOptions, 'fetchTree' | 'budgetMs' | 'maxDepth' | 'maxEntries' | 'pageSize' | 'requestIntervalMs'>> & ProbeShareOptions): Promise<ProbeShareResult> {
  const startedAt = Date.now()
  const pwdId = url.match(/\/s\/([a-zA-Z0-9_-]{6,})/)?.[1]
  if (!pwdId) {
    return { linkStatus: LINK_STATUS.ERROR, reason: '夸克链接无法解析 pwd_id', title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }
  const fetchImpl = opts.fetchImpl || fetch
  const passcode = (opts.extractCode || '').trim()

  // ① token（passcode 传提取码；缺失时 41008）
  const tokenJson: any = await quarkFetch(
    'https://drive-h.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', referer: 'https://pan.quark.cn/' },
      body: JSON.stringify({ pwd_id: pwdId, passcode }),
    },
    { fetchFn: fetchImpl, deadline: startedAt + opts.budgetMs },
  )

  if (tokenJson?.code !== 0) {
    const code = Number(tokenJson?.code)
    const message = String(tokenJson?.message || '').trim()
    // 41008 缺提取码：data 仍带 title/file_num，分享存在 → VALID（修误杀）
    if (code === 41008) {
      const title = tokenJson?.data?.title || null
      const fileCount = tokenJson?.data?.file_num ?? null
      return {
        linkStatus: LINK_STATUS.VALID,
        reason: `分享存在（需提取码，未提供${title ? '，标题可判' : ''}）`,
        title: title ? String(title) : null,
        fileCount: fileCount !== null ? Number(fileCount) : null,
        tree: null,
        totalSize: null,
        truncated: false,
        elapsedMs: Date.now() - startedAt,
      }
    }
    if (code === 41007) {
      return { linkStatus: LINK_STATUS.INVALID, reason: '夸克接口: 提取码错误', title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
    }
    // 其余（好友已取消分享 / 分享不存在 / 41038 审核中等）→ INVALID
    return { linkStatus: LINK_STATUS.INVALID, reason: `夸克接口: ${message || `错误码 ${code}`}`, title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }

  const stoken: string = tokenJson?.data?.stoken || ''
  if (!stoken) {
    return { linkStatus: LINK_STATUS.ERROR, reason: '夸克接口返回 code=0 但缺 stoken', title: tokenJson?.data?.title || null, fileCount: tokenJson?.data?.file_num ?? null, tree: null, totalSize: null, truncated: false, elapsedMs: Date.now() - startedAt }
  }

  const ctx: QuarkProbeContext = {
    pwdId,
    stoken,
    fetchFn: fetchImpl,
    deadline: startedAt + opts.budgetMs,
    intervalMs: opts.requestIntervalMs,
    pageSize: opts.pageSize,
    maxDepth: opts.maxDepth,
    maxEntries: opts.maxEntries,
    entryCount: 0,
    truncated: false,
  }

  // ② 根目录首层（detail 带 _fetch_share=1，share 元信息顺带拿）
  await sleep(ctx.intervalMs)
  let rootRes = await quarkListDir('0', 0, ctx)
  let rootList = rootRes.list
  // 单文件夹包裹形态：根 list 空 && share.first_file 是目录 → 从 first_file.fid 进
  let rootNameFallback = ''
  if (rootList.length === 0) {
    const ff = rootRes.share?.first_file
    if (ff?.dir === true && ff.fid) {
      rootNameFallback = String(ff.file_name || '')
      await sleep(ctx.intervalMs)
      rootRes = await quarkListDir(String(ff.fid), 0, ctx)
      rootList = rootRes.list
    }
  }

  const shareTitle = rootRes.share?.title ? String(rootRes.share.title) : null
  const fileCount = rootRes.share?.file_num !== undefined && rootRes.share?.file_num !== null ? Number(rootRes.share.file_num) : null

  const result = (): ProbeShareResult => ({
    linkStatus: LINK_STATUS.VALID,
    reason: '夸克接口返回 stoken，分享存在',
    title: shareTitle,
    fileCount,
    tree: null,
    totalSize: null,
    truncated: ctx.truncated,
    elapsedMs: Date.now() - startedAt,
  })

  if (!opts.fetchTree) return result()

  // ③ 递归建树
  ctx.entryCount = rootList.length // 根层先计数
  const children = await quarkBuildNode(rootList, 0, ctx)
  const tree: FileTreeNode = { name: shareTitle || rootNameFallback || '分享根目录', type: 'dir', children }
  const treeCount = countEntries([tree]) - 1
  return {
    ...result(),
    tree,
    fileCount: fileCount ?? treeCount,
    totalSize: ctx.truncated ? null : sumFileSize([tree]),
  }
}

/** detail 响应里的 share 元信息（title/file_num/first_file），独立小请求便于复用 */
async function quarkFetchDetailShare(ctx: QuarkProbeContext): Promise<any> {
  const params = new URLSearchParams()
  params.set('pr', 'ucpro')
  params.set('fr', 'pc')
  params.set('pwd_id', ctx.pwdId)
  params.set('stoken', ctx.stoken)
  params.set('pdir_fid', '0')
  params.set('_page', '1')
  params.set('_size', '1')
  params.set('_fetch_banner', '0')
  params.set('_fetch_share', '1')
  params.set('_fetch_total', '1')
  params.set('_sort', 'file_type:asc,file_name:asc')
  const json = await quarkFetch(`https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail?${params}`, { method: 'GET', headers: { referer: 'https://pan.quark.cn/' } }, ctx)
  if (json?.code !== 0) throw new Error(`夸克 detail(share) 错误: ${json?.message || `code ${json?.code}`}`)
  return json?.data?.share || null
}

// ---------- 标题决策（白名单启发式，2026-09-02 .temp/repair-share-title.ts 全量回填实战验证） ----------

export interface TitleDecisionInput {
  /** 爬取时的搜索词（"纸钞屋 百度网盘"），从中取首段作为关键词 */
  searchQuery: string | null
  /** 平台侧真实分享标题（probeShare.title） */
  realTitle: string | null
  /** 树根 + 一级目录/文件名（第三证据源，realTitle 是骨架时树名更可信） */
  treeRootNames: string[]
  /** 现存 title（回填场景；新爬取传 null） */
  currentTitle?: string | null
  /** TMDB 元数据（V2 决策：官方标题做锚点，防同名/合集资源偏移） */
  tmdb?: { title: string; originalTitle: string | null; notFound?: boolean } | null
}

export interface TitleDecision {
  /** 最终落库 title */
  title: string
  /** 采用了哪个证据：真实标题 / 树名 / 搜索关键词 / 保留原值 */
  source: 'real-title' | 'real-tree' | 'keyword' | 'keep-current'
  reason: string
}

/** searchQuery → 首个有效 token（按空白/中文标点切分）；空返回 null */
function extractKeyword(searchQuery: string | null | undefined): string | null {
  if (!searchQuery) return null
  const cleaned = searchQuery.replace(/[\s　]+/g, ' ').trim()
  if (!cleaned) return null
  const first = cleaned.split(/[\s　,，.。;；]/)[0]?.trim()
  return first || null
}

/** 去标点 + 小写后的 substring 匹配（"纸钞屋（全集）" 含 "纸钞屋"） */
function looseContains(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false
  const h = haystack.replace(/[\s　\p{P}]+/gu, '').toLowerCase()
  const n = needle.replace(/[\s　\p{P}]+/gu, '').toLowerCase()
  return !!n && h.includes(n)
}

/**
 * 标题决策 V2（2026-09-04 回迁 demo decideTitleV2）：
 * - 有 TMDB 元数据时：官方标题（中文名/原名）做锚点，realTitle / 树名 / snippet 标题
 *   须与官方标题一致才采信，否则一律退回搜索关键词——修复旧 looseContains
 *   "资源文件名碰巧含片名（同名/合集）导致 title 偏移大" 的问题
 * - 无 TMDB / TMDB 未命中：降级旧逻辑（realTitle/树名含关键词即采信）
 */
export function decideShareTitle(input: TitleDecisionInput): TitleDecision {
  const { realTitle, treeRootNames, currentTitle, tmdb } = input
  const keyword = extractKeyword(input.searchQuery)

  // 无搜索词 → 无从校验，保留原值（.temp 同款保守行为）
  if (!keyword) {
    return { title: currentTitle ?? '', source: 'keep-current', reason: '搜索词为空，保留原 title' }
  }

  // 关键词过短（单字）时 substring 误判率高：退用整个 searchQuery 做匹配与兜底
  const matchKey = keyword.length >= 2 ? keyword : input.searchQuery!.trim()
  const fallbackTitle = keyword.length >= 2 ? keyword : input.searchQuery!.trim()

  // V2：TMDB 官方标题锚点（防偏移）
  if (tmdb && !tmdb.notFound) {
    const official = [tmdb.title, tmdb.originalTitle].filter(Boolean).map(t => cleanTitleForMatch(t))
    const matchesOfficial = (v: string | null | undefined): boolean =>
      !!v && official.includes(cleanTitleForMatch(v))

    if (matchesOfficial(realTitle)) {
      return { title: tmdb.title, source: 'real-title', reason: `平台标题与 TMDB 官方标题一致` }
    }
    const treeHit = treeRootNames.find(n => matchesOfficial(n))
    if (treeHit) {
      return { title: tmdb.title, source: 'real-tree', reason: `树名「${treeHit.trim().slice(0, 30)}」与 TMDB 官方标题一致` }
    }
    if (matchesOfficial(currentTitle)) {
      return { title: tmdb.title, source: 'snippet-title', reason: `搜索标题与 TMDB 官方标题一致` }
    }
    return { title: fallbackTitle, source: 'keyword', reason: `各来源标题均与 TMDB 官方标题不符，兜底搜索词「${fallbackTitle}」` }
  }

  // 降级（无 TMDB）：旧 looseContains 逻辑
  if (realTitle && realTitle.trim()) {
    if (looseContains(realTitle, matchKey)) {
      return { title: realTitle.trim(), source: 'real-title', reason: `真实标题含关键词「${matchKey}」` }
    }
  }

  // 树名兜底（realTitle 缺失或是骨架时，一级目录名常是资源名）
  const treeHit = treeRootNames.find(name => name && looseContains(name, matchKey))
  if (treeHit) {
    return { title: treeHit.trim(), source: 'real-tree', reason: `树名「${treeHit.trim().slice(0, 30)}」含关键词「${matchKey}」` }
  }

  // 关键词兜底（比 SERP searchTitle 可信：来自片库/豆瓣）
  return { title: fallbackTitle, source: 'keyword', reason: `平台标题不含关键词，兜底用搜索词「${fallbackTitle}」` }
}

/** 匹配用标题清洗：去「｜尾巴」+ 分辨率/来源噪声 + 标点 + 小写（对齐 TmdbMetaService.cleanTitle） */
function cleanTitleForMatch(raw: string): string {
  return raw
    .split('｜')[0]
    .replace(/[[【(（]?\s*(4K|8K|2K|1080[Pp]|720[Pp]|2160[Pp]|60帧|蓝光|高清|超清|中字|双语|特效字幕?|无水印|完整版|全集|网盘)\s*[\]】)）]?/g, ' ')
    .replace(/[\s　\p{P}]+/gu, '')
    .toLowerCase()
    .trim()
}

// ---------- 平台分发 ----------

/**
 * 内容级探测入口。
 * 返回 null = 该平台未接入本探测器，调用方回落 panLinkChecker.verifyPanLink。
 * 抛错 = 网络层失败（含 429），调用方按 ERROR 处理，不可判 INVALID。
 */
export async function probeShare(url: string, options: ProbeShareOptions = {}): Promise<ProbeShareResult | null> {
  const opts = {
    extractCode: options.extractCode ?? null,
    fetchTree: options.fetchTree ?? true,
    budgetMs: options.budgetMs ?? 8000,
    maxDepth: options.maxDepth ?? 4,
    maxEntries: options.maxEntries ?? 500,
    pageSize: options.pageSize ?? 50,
    requestIntervalMs: options.requestIntervalMs ?? 400,
    fetchImpl: options.fetchImpl,
  }

  const platform = detectPlatform(url)
  try {
    if (platform === 'QUARK') {
      return await quarkProbe(url, opts)
    }
    if (platform === 'ALIYUN') {
      return await aliyunProbe(url, opts)
    }
    // BAIDU / XUNLEI / ... 后续接入；当前回落老链路
    return null
  } catch (err: any) {
    if (err instanceof QuarkRateLimitError) {
      return { linkStatus: LINK_STATUS.ERROR, reason: err.message, title: null, fileCount: null, tree: null, totalSize: null, truncated: false, elapsedMs: 0 }
    }
    detailOnlyLogger.trace(`[panShareProber] ${platform} 探测异常: ${url} -> ${err?.message || err}`)
    throw err
  }
}
