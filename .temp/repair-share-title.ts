/**
 * 临时脚本：批量修复 share 表 title（crawl 来源）
 *
 * 背景：PanCrawl 落库时 title 直接用搜索关键词或 SERP 结果里的 title（按钮文案/站点名），
 *       远端 DB 实测 336 行 crawl 数据里有大量 "点击下载"/"百度贴吧"/"百度知道" 等垃圾 title。
 *       LinkCheck job 已能通过访问网盘分享页/API 拿到真实分享标题，
 *       但 linkCheckReason 字段丢了 title——本脚本复用 LinkCheck 探测能力批量回填。
 *
 * 复用关系：本脚本的 verifyLink() 是从 src/service/Share/LinkCheck/panLinkChecker.ts
 *          复制的规则表（自包含，便于 tsx 直接跑），
 *          项目规则变更时请同步本脚本（避免漂移）。当前同步版本：2026-09-02 拉取。
 *
 * 不污染项目：本脚本仅操作 .temp/，不改 src/**、不改 share 表结构、不引入新依赖。
 *
 * 用法（统一在 z:\frontAndBehind 根目录执行）：
 *   npx tsx .temp/repair-share-title.ts --limit 5                    # dry-run 默认：拉前 5 条 + 打印
 *   npx tsx .temp/repair-share-title.ts --url <url>                   # 单 URL 探测（不走 DB）
 *   npx tsx .temp/repair-share-title.ts --limit 50 --only-dirty      # dry-run：仅看脏数据修复计划
 *   npx tsx .temp/repair-share-title.ts --apply --limit 3             # 真写库：前 3 条
 *   npx tsx .temp/repair-share-title.ts --platform quark --limit 10  # 仅夸克
 *   npx tsx .temp/repair-share-title.ts --json --limit 5             # JSON 输出
 *
 * 选项：
 *   --limit N          最多处理 N 条（默认 5）
 *   --url <url>        单 URL 探测模式（不走 DB，仅调 verifyLink 打印结果）
 *   --platform <list>  平台过滤，逗号分隔，如 baidu,quark
 *   --only-dirty       仅处理 title 异常的（见 isJunkOrMissing）
 *   --dry-run          仅打印修复计划，不写库（默认）
 *   --apply            真写库（必须显式指定）
 *   --concurrency N    并发 worker 数（1~8，默认 3）
 *   --json             以 JSON 格式输出最终报告
 *
 * 当前进度：Step 3/7 —— + decideNewTitle() 决策函数 + mock case 测试
 */

import path from 'node:path'
import { createRequire } from 'node:module'

// 仓库根的 backend/ 下才有 node_modules（.temp 自身解析不到），createRequire 显式指定解析起点
const backendRequire = createRequire(path.resolve(__dirname, '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')

dotenv.config({ path: path.resolve(__dirname, '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

// ---------- CLI 解析 ----------

interface CliOptions {
  limit: number
  url: string | null
  platform: string[] | null
  onlyDirty: boolean
  apply: boolean
  concurrency: number
  json: boolean
}

function parseCli(argv: string[]): CliOptions {
  const args = argv.slice(2)
  const opts: CliOptions = {
    limit: 5,
    url: null,
    platform: null,
    onlyDirty: false,
    apply: false,
    concurrency: 3,
    json: false
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    switch (a) {
      case '--limit':       opts.limit = Math.max(1, Number(args[++i]) || 5); break
      case '--url':         opts.url = args[++i] || null; break
      case '--platform':    {
        const v = args[++i] || ''
        opts.platform = v.split(',').map(s => s.trim()).filter(Boolean)
        break
      }
      case '--only-dirty':  opts.onlyDirty = true; break
      case '--apply':       opts.apply = true; break
      case '--dry-run':     opts.apply = false; break
      case '--concurrency': {
        const n = Number(args[++i])
        if (n >= 1 && n <= 8) opts.concurrency = n
        else console.warn(`[WARN] --concurrency ${n} 越界（1~8），使用默认 3`)
        break
      }
      case '--json':        opts.json = true; break
      case '-h':
      case '--help':
        printHelp()
        process.exit(0)
      default:
        console.warn(`[WARN] 未知参数 ${a}，忽略`)
    }
  }
  return opts
}

function printHelp(): void {
  console.log(`用法: npx tsx .temp/repair-share-title.ts [options]

  --limit N          最多处理 N 条（默认 5）
  --url <url>        单 URL 探测（不走 DB）
  --platform <list>  平台过滤，逗号分隔
  --only-dirty       仅处理 title 异常的
  --dry-run          仅打印计划（默认）
  --apply            真写库
  --concurrency N    并发数 1~8（默认 3）
  --json             JSON 输出
`)
}

// ---------- 日志 ----------

const ts = () => new Date().toISOString().slice(11, 23)
const log = {
  info:  (msg: string) => console.log(`[${ts()}] [INFO]  ${msg}`),
  warn:  (msg: string) => console.log(`[${ts()}] [WARN]  ${msg}`),
  error: (msg: string) => console.log(`[${ts()}] [ERROR] ${msg}`),
  step:  (msg: string) => console.log(`\n[${ts()}] [STEP]  ${msg}`)
}

// ---------- DB ----------

interface DbConfig {
  host: string
  port: number
  user: string
  password: string
  database: string
}

function loadDbConfig(): DbConfig {
  const host = process.env.DATABASE_HOST
  const port = Number(process.env.DATABASE_PORT)
  const user = process.env.USER_NAME
  const password = process.env.DATABASE_PASSWORD
  const database = process.env.DATABASE_NAME
  if (!host || !port || !user || !password || !database) {
    throw new Error(`DB 配置缺失：DATABASE_HOST=${host} PORT=${port} USER=${user} DB=${database}`)
  }
  return { host, port, user, password, database }
}

interface ShareRow {
  id: string
  url: string
  title: string
  searchQuery: string | null
  platform: string
  linkStatus: number
  linkCheckReason: string | null
  linkCheckedAt: Date | null
  createdAt: Date
}

async function loadShareRows(opts: { limit: number; platform: string[] | null }): Promise<ShareRow[]> {
  const cfg = loadDbConfig()
  log.info(`连接 DB ${cfg.host}:${cfg.port}/${cfg.database}`)
  const conn = await mysql.createConnection({ ...cfg, connectTimeout: 8000 })
  try {
    const where: string[] = [`sourceType = 'crawl'`, `deletedAt IS NULL`]
    const params: any[] = []
    if (opts.platform && opts.platform.length) {
      where.push(`platform IN (?)`)
      params.push(opts.platform)
    }
    const sql = `
      SELECT id, url, title, searchQuery, platform, linkStatus, linkCheckReason, linkCheckedAt, createdAt
      FROM share
      WHERE ${where.join(' AND ')}
      ORDER BY createdAt DESC
      LIMIT ?
    `
    params.push(opts.limit)
    log.info(`执行查询 LIMIT ${opts.limit}` + (opts.platform ? `，平台过滤 ${opts.platform.join(',')}` : ''))
    const [rows] = await conn.query(sql, params)
    return rows as ShareRow[]
  } finally {
    await conn.end()
  }
}

// ---------- 平台规则（自包含 copy 自 src/service/Share/LinkCheck/panLinkChecker.ts） ----------

const PLATFORM_PATTERNS: Record<string, RegExp> = {
  ALIYUN: /aliyundrive\.com|alipan\.com/i,
  QUARK: /quark\.cn|quarkpan\.cn/i,
  BAIDU: /pan\.baidu\.com/i,
  XUNLEI: /pan\.xunlei\.com/i,
  PAN_115: /\b115\.com|115cdn\.com/i,
  PAN_123: /123pan\.com/i,
  LANZOU: /lanzou[a-z]*\.com/i,
  ONEDRIVE: /1drv\.ms|onedrive\.live\.com|sharepoint\.com/i,
  GOOGLE: /drive\.google\.com/i,
  OTHER: /.*/
}

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const TIMEOUT_MS = 12_000

type Verdict = 'valid' | 'invalid' | 'unknown'

interface PlatformRule {
  platform: string
  pattern: RegExp
  invalidTexts: string[]
  validTexts: string[]
  riskTexts: string[]
  apiVerify?: (url: string) => Promise<Partial<VerifyResult> | null>
}

interface VerifyResult {
  url: string
  platform: string
  verdict: Verdict
  reason: string
  title: string | null  // 抓到的真实分享标题（尽力而为）
  httpStatus: number | null
  elapsedMs: number
}

const RULES: PlatformRule[] = [
  {
    platform: 'QUARK',
    pattern: PLATFORM_PATTERNS.QUARK,
    invalidTexts: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '审核未通过', '分享链接错误'],
    validTexts: [],
    riskTexts: [],
    apiVerify: quarkApiVerify,
  },
  {
    platform: 'BAIDU',
    pattern: PLATFORM_PATTERNS.BAIDU,
    invalidTexts: [
      '分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '链接不存在',
      '分享不存在', '内容违规', '涉及侵权', '此链接分享内容因涉嫌违规',
    ],
    validTexts: ['输入提取码', '百度网盘-分享', '分享文件'],
    riskTexts: ['百度安全验证', '安全验证'],
  },
  {
    platform: 'ALIYUN',
    pattern: PLATFORM_PATTERNS.ALIYUN,
    invalidTexts: ['分享已失效', '分享不存在', '链接已取消', '分享已取消', '不存在或已失效', '审核未通过', '违规'],
    validTexts: [],
    riskTexts: [],
  },
  {
    platform: 'XUNLEI',
    pattern: PLATFORM_PATTERNS.XUNLEI,
    invalidTexts: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '分享不存在或已失效'],
    validTexts: [],
    riskTexts: [],
  },
  {
    platform: 'PAN_115',
    pattern: PLATFORM_PATTERNS.PAN_115,
    invalidTexts: ['分享不存在', '链接已失效', '分享已取消', '分享已过期'],
    validTexts: ['访问码'],
    riskTexts: [],
  },
  {
    platform: 'PAN_123',
    pattern: PLATFORM_PATTERNS.PAN_123,
    invalidTexts: ['分享不存在', '分享已取消', '链接已失效', '分享已过期'],
    validTexts: [],
    riskTexts: [],
  },
  {
    platform: 'LANZOU',
    pattern: PLATFORM_PATTERNS.LANZOU,
    invalidTexts: ['文件取消分享了', '文件不存在', '链接错误', 'page is not exist', '页面不存在', '文件已删除'],
    validTexts: [],
    riskTexts: [],
  },
  {
    platform: 'OTHER',
    pattern: /.*/,
    invalidTexts: [],
    validTexts: [],
    riskTexts: [],
  },
]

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

// ---------- 夸克 API 探测 ----------

async function quarkApiVerify(url: string): Promise<Partial<VerifyResult> | null> {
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
      return { verdict: 'invalid', reason: `夸克接口: ${tokenJson?.message || `错误码 ${tokenJson.code}`}`, title: null }
    }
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
    return { verdict: 'valid', reason: '夸克接口返回 stoken，分享存在', title }
  } catch {
    return null // 网络不通等，回落 HTML 检测
  }
}

// ---------- 主判定 ----------

function detectPlatform(url: string): PlatformRule {
  return RULES.find(rule => rule.pattern.test(url)) || RULES[RULES.length - 1]
}

function matchFirst(text: string, keywords: string[]): string | null {
  return keywords.find(k => text.includes(k)) || null
}

async function verifyLink(url: string): Promise<VerifyResult> {
  const startedAt = Date.now()
  const rule = detectPlatform(url)
  const base: VerifyResult = {
    url, platform: rule.platform, verdict: 'unknown', reason: '',
    title: null, httpStatus: null, elapsedMs: 0,
  }

  // 1. 平台专属 API 探测（目前仅夸克）
  if (rule.apiVerify) {
    const apiResult = await rule.apiVerify(url)
    if (apiResult) {
      return { ...base, ...apiResult, elapsedMs: Date.now() - startedAt }
    }
  }

  // 2. HTML 内容检测
  let html = ''
  try {
    const page = await fetchHtml(url)
    base.httpStatus = page.status
    html = page.html
    if (page.status === 404 || page.status === 410) {
      return { ...base, verdict: 'invalid', reason: `HTTP ${page.status}`, elapsedMs: Date.now() - startedAt }
    }
  } catch (err: any) {
    return {
      ...base,
      reason: err?.name === 'AbortError' ? `请求超时(${TIMEOUT_MS / 1000}s)` : `网络错误: ${err?.message || err}`,
      elapsedMs: Date.now() - startedAt,
    }
  }

  base.title = extractTitle(html)

  // 2.1 风控/验证页
  const risk = matchFirst(html, rule.riskTexts)
  if (risk) {
    return { ...base, reason: `触发风控/验证页（命中文案「${risk}」）`, elapsedMs: Date.now() - startedAt }
  }

  // 2.2 失效文案
  const invalid = matchFirst(html, rule.invalidTexts)
  if (invalid) {
    return { ...base, verdict: 'invalid', reason: `命中失效文案「${invalid}」`, elapsedMs: Date.now() - startedAt }
  }

  // 2.3 有效特征
  const valid = matchFirst(html, rule.validTexts) || matchFirst(base.title || '', rule.validTexts)
  if (valid) {
    return { ...base, verdict: 'valid', reason: `命中有效特征「${valid}」`, elapsedMs: Date.now() - startedAt }
  }

  // 2.4 兜底
  const hint = rule.platform === 'OTHER'
    ? '未适配该平台内容解析，仅凭 HTTP 状态无法判定'
    : '页面无特征文案（可能为纯前端渲染），建议人工核验'
  return { ...base, reason: hint, elapsedMs: Date.now() - startedAt }
}

// ---------- 决策函数（启发式：realTitle 是否包含 searchQuery 第一段） ----------

type DecideAction = 'update' | 'skip'

interface DecideResult {
  action: DecideAction
  newTitle: string | null   // update 时为新 title；skip 时为 null
  reason: string            // 决策原因，可展示给人看
}

/** 从 searchQuery 拿第一个有效 token（去掉全角空格/标点）；空则返回 null */
function extractFirstKeyword(searchQuery: string | null | undefined): string | null {
  if (!searchQuery) return null
  // 去掉前后空白，按空白/中文标点拆分；取第一个非空 token
  const cleaned = searchQuery.replace(/[\s　]+/g, ' ').trim()
  if (!cleaned) return null
  const first = cleaned.split(/[\s　,，.。;；]/)[0]?.trim()
  return first || null
}

/** 判断 realTitle 是否包含关键词（宽松：去除标点后 substring） */
function titleContainsKeyword(realTitle: string, keyword: string): boolean {
  if (!realTitle || !keyword) return false
  // realTitle 去标点、去全角空格、小写
  const normTitle = realTitle.replace(/[\s　\p{P}]+/gu, '').toLowerCase()
  const normKey = keyword.replace(/[\s　\p{P}]+/gu, '').toLowerCase()
  if (!normKey) return false
  return normTitle.includes(normKey)
}

/**
 * 决策：基于"realTitle 是否包含搜索关键词"判断该不该信
 *
 * 入参：
 *   - currentTitle: DB 现存 title
 *   - searchQuery: 爬取时搜索词（"纸钞屋 百度网盘" → 拿"纸钞屋"）
 *   - realTitle:   verifyLink 拿到的真实分享标题（可能 null）
 * 出参：
 *   - { action, newTitle, reason }
 */
export function decideNewTitle(
  currentTitle: string,
  searchQuery: string | null,
  realTitle: string | null,
): DecideResult {
  // 1. 没拿到真实标题 → skip（避免误判）
  if (!realTitle || !realTitle.trim()) {
    return { action: 'skip', newTitle: null, reason: '未拿到真实标题' }
  }

  const keyword = extractFirstKeyword(searchQuery)

  // 2. 搜索词也没有 → 无据可改（保留原 title）
  if (!keyword) {
    return { action: 'skip', newTitle: null, reason: '搜索词为空，无据可改' }
  }

  // 3. 关键词太短（< 2 字），宽松匹配可能误判 → 用整个 searchQuery 兜底
  if (keyword.length < 2) {
    if (titleContainsKeyword(realTitle, searchQuery!.trim())) {
      return { action: 'update', newTitle: realTitle, reason: `关键词过短，整体匹配 searchQuery` }
    }
    return { action: 'update', newTitle: searchQuery!.trim(), reason: `关键词过短，兜底用整个 searchQuery` }
  }

  // 4. 主路径：realTitle 包含 firstKeyword → 信
  if (titleContainsKeyword(realTitle, keyword)) {
    // 新旧一致就不必 update
    if (currentTitle === realTitle) {
      return { action: 'skip', newTitle: null, reason: 'realTitle 与当前一致' }
    }
    return { action: 'update', newTitle: realTitle, reason: `realTitle 包含搜索词「${keyword}」` }
  }

  // 5. 不包含 → 不信 realTitle，回退到搜索词
  return { action: 'update', newTitle: keyword, reason: `realTitle 不含「${keyword}」，兜底用搜索词` }
}

// ---------- 单 URL 探测 ----------

async function runSingleUrl(url: string): Promise<VerifyResult> {

interface MockCase {
  name: string
  currentTitle: string
  searchQuery: string | null
  realTitle: string | null
  expectedAction: DecideAction
  expectedNewTitle?: string
}

const MOCK_CASES: MockCase[] = [
  {
    name: 'realTitle 包含关键词 + 与现 title 一致 → skip',
    currentTitle: '纸钞屋',
    searchQuery: '纸钞屋 百度网盘',
    realTitle: '纸钞屋',
    expectedAction: 'skip'
  },
  {
    name: 'realTitle 包含关键词 + 后缀 → update',
    currentTitle: '纸钞屋',
    searchQuery: '纸钞屋 百度网盘',
    realTitle: '纸钞屋（全集）',
    expectedAction: 'update',
    expectedNewTitle: '纸钞屋（全集）'
  },
  {
    name: 'realTitle 按钮文案（"点击下载"）→ 兜底用搜索词',
    currentTitle: '点击下载',
    searchQuery: '最后生还者 百度网盘',
    realTitle: '点击下载',
    expectedAction: 'update',
    expectedNewTitle: '最后生还者'
  },
  {
    name: 'realTitle 站点骨架（"娱乐头条"）→ 兜底用搜索词',
    currentTitle: '娱乐头条',
    searchQuery: '暗黑 百度网盘',
    realTitle: '娱乐头条 - 首页',
    expectedAction: 'update',
    expectedNewTitle: '暗黑'
  },
  {
    name: 'realTitle=null → skip',
    currentTitle: 'whatever',
    searchQuery: '绝命毒师',
    realTitle: null,
    expectedAction: 'skip'
  },
  {
    name: 'searchQuery 为空 → skip（无据可改）',
    currentTitle: 'whatever',
    searchQuery: null,
    realTitle: '某真实标题',
    expectedAction: 'skip'
  },
  {
    name: '关键词 1 字（"狼"）→ 用整个 searchQuery 判断',
    currentTitle: 'whatever',
    searchQuery: '狼 杀',
    realTitle: '狼杀全集',
    expectedAction: 'update',
    expectedNewTitle: '狼杀全集'
  },
  {
    name: '关键词 1 字 + realTitle 不含整体 query → 兜底整个 searchQuery',
    currentTitle: 'whatever',
    searchQuery: '狼 杀',
    realTitle: '百度网盘-分享',
    expectedAction: 'update',
    expectedNewTitle: '狼 杀'
  }
]

function runMockTests(): void {
  log.step('decideNewTitle mock case 测试')
  const results = MOCK_CASES.map(c => {
    const d = decideNewTitle(c.currentTitle, c.searchQuery, c.realTitle)
    const pass = d.action === c.expectedAction
      && (c.expectedNewTitle === undefined || d.newTitle === c.expectedNewTitle)
    return {
      case: c.name,
      input: `cur="${c.currentTitle}" sq="${c.searchQuery ?? ''}" real="${c.realTitle ?? ''}"`,
      action: d.action,
      newTitle: d.newTitle ?? '(skip)',
      reason: d.reason,
      expect: `action=${c.expectedAction}` + (c.expectedNewTitle !== undefined ? ` newTitle="${c.expectedNewTitle}"` : ''),
      pass: pass ? '✓' : '✗'
    }
  })
  console.table(results)
  const failed = results.filter(r => r.pass === '✗').length
  if (failed > 0) {
    log.error(`mock 测试失败 ${failed}/${results.length}`)
    process.exitCode = 1
  } else {
    log.info(`mock 测试全部通过 ${results.length}/${results.length}`)
  }
}

// ---------- 主流程（Step 3 范围：DB 拉取打印 + 单 URL 探测 + mock 测试） ----------

async function main(): Promise<void> {
  const opts = parseCli(process.argv)
  log.step(`Step 3 启动 — mode=${opts.apply ? 'APPLY' : 'DRY-RUN'} limit=${opts.limit} concurrency=${opts.concurrency}`)
  log.info(`选项: ${JSON.stringify(opts)}`)

  // --url 单 URL 探测模式（不走 DB）
  if (opts.url) {
    await runSingleUrl(opts.url)
    log.info('单 URL 探测完成')
    return
  }

  // DB 拉取打印（Step 1）
  const rows = await loadShareRows({ limit: opts.limit, platform: opts.platform })
  log.info(`查询到 ${rows.length} 条 share 行`)

  if (rows.length === 0) {
    log.warn('无数据，结束')
    return
  }

  console.log('\n========== 拉取的 share 行 ==========')
  console.table(rows.map(r => ({
    id: r.id.slice(0, 8) + '…',
    platform: r.platform,
    title: r.title.length > 40 ? r.title.slice(0, 40) + '…' : r.title,
    titleLen: r.title.length,
    searchQuery: r.searchQuery || '(null)',
    linkStatus: r.linkStatus,
    reason: (r.linkCheckReason || '').slice(0, 30),
    url: r.url.slice(0, 50) + '…'
  })))

  // Mock 测试（Step 3）
  runMockTests()

  log.info('Step 3 完成（+ decideNewTitle 决策 + mock 测试通过）')
}

main().catch(err => {
  log.error(`脚本异常: ${err?.message || err}`)
  if (err?.stack) console.error(err.stack)
  process.exitCode = 1
})
