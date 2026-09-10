/**
 * 网盘分享链接有效性检测（demo 脚本，只读不写库）
 *
 * 背景：PanCrawl 爬取到的网盘链接入库时直接标记 ONLINE（PanCrawlService.persistResource），
 * 从未访问过链接本身，无法区分"资源真实有效"和"分享早已被取消"。
 * 本脚本通过请求网盘分享页 / 公开接口，抓取链接下的实际内容，判定资源是否有效。
 *
 * 判定三态：
 *   valid   资源有效（能拿到分享标题 / 文件列表 / 提取码页）
 *   invalid 资源失效（命中失效文案：已取消 / 已删除 / 不存在 / 违规 / HTTP 404）
 *   unknown 无法判定（网络不通 / 触发风控验证 / 平台未适配内容解析）
 *
 * 用法（在 backend/apps/crossPlatformBackend 目录下运行）：
 *   npx tsx ../../.temp/check-pan-link.ts <url> [url2 ...]   检测指定链接
 *   npx tsx ../../.temp/check-pan-link.ts --demo             用内置样例（编造的失效链接）演示判定链路
 *   npx tsx ../../.temp/check-pan-link.ts --db [N]           从 share 表拉最近 N 条 crawl 链接批量体检（默认 10）
 *   任意模式追加 --json                                      以 JSON 输出结果
 */

import path from 'node:path'
import { createRequire } from 'node:module'

// ---------- 常量 ----------

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const TIMEOUT_MS = 12_000
// 仓库根的 backend/ 下才有 node_modules（.temp 自身解析不到），createRequire 显式指定解析起点
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))

type Verdict = 'valid' | 'invalid' | 'unknown'

interface VerifyResult {
  url: string
  platform: string
  verdict: Verdict
  reason: string
  title: string | null // 抓到的分享标题（"实际内容"），尽力而为
  httpStatus: number | null
  elapsedMs: number
}

// ---------- 平台规则表 ----------
// 文案匹配基于各网盘分享页的公开 HTML，平台改版后可能漂移，命中即判 invalid/valid，均未命中归 unknown
// 与 src/config/shareEnums.ts 的 PLATFORM_PATTERNS 保持同一识别口径

interface PlatformRule {
  platform: string
  pattern: RegExp
  invalidTexts: string[] // 命中 → 资源失效
  validTexts: string[]   // 命中 → 资源有效（如提取码页 = 分享存在）
  riskTexts: string[]    // 命中 → 触发风控/安全验证，无法判定
  /** 可选 API 探测（HTML 之前优先执行），返回 null 表示探测不可用、回落 HTML */
  apiVerify?: (url: string) => Promise<Partial<VerifyResult> | null>
}

const RULES: PlatformRule[] = [
  {
    // 夸克：公开分享页 token 接口无需登录，能同时拿到 stoken 与分享标题，是判定最可靠的平台
    platform: 'QUARK',
    pattern: /quark\.cn|quarkpan\.cn/i,
    invalidTexts: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '审核未通过', '分享链接错误'],
    validTexts: [],
    riskTexts: [],
    apiVerify: quarkApiVerify,
  },
  {
    // 百度：有效分享 200 直出文件列表或 302 到提取码页(/share/init)，失效页有固定文案
    platform: 'BAIDU',
    pattern: /pan\.baidu\.com/i,
    invalidTexts: [
      '分享的文件已经被取消', '分享的文件已经被删除', '你访问的页面不存在', '链接不存在',
      '分享不存在', '内容违规', '涉及侵权', '此链接分享内容因涉嫌违规',
    ],
    validTexts: ['输入提取码', '百度网盘-分享', '分享文件'],
    riskTexts: ['百度安全验证', '安全验证'],
  },
  {
    // 阿里：分享页有 SSR，失效时页面文案明确；有效时 <title> 为分享文件名
    platform: 'ALIYUN',
    pattern: /aliyundrive\.com|alipan\.com/i,
    invalidTexts: ['分享已失效', '分享不存在', '链接已取消', '分享已取消', '不存在或已失效', '审核未通过', '违规'],
    validTexts: [],
    riskTexts: [],
  },
  {
    platform: 'XUNLEI',
    pattern: /pan\.xunlei\.com/i,
    invalidTexts: ['分享已取消', '分享不存在', '链接已失效', '分享已过期', '分享不存在或已失效'],
    validTexts: [],
    riskTexts: [],
  },
  {
    platform: 'PAN_115',
    pattern: /\b115\.com|115cdn\.com/i,
    invalidTexts: ['分享不存在', '链接已失效', '分享已取消', '分享已过期'],
    validTexts: ['访问码'],
    riskTexts: [],
  },
  {
    platform: 'PAN_123',
    pattern: /123pan\.com/i,
    invalidTexts: ['分享不存在', '分享已取消', '链接已失效', '分享已过期'],
    validTexts: [],
    riskTexts: [],
  },
  {
    // 蓝奏云：纯服务端渲染，判定最直观
    platform: 'LANZOU',
    pattern: /lanzou[a-z]*\.com/i,
    invalidTexts: ['文件取消分享了', '文件不存在', '链接错误', 'page is not exist', '页面不存在', '文件已删除'],
    validTexts: [],
    riskTexts: [],
  },
  {
    // OneDrive / Google Drive / 其他：demo 不做内容解析，仅凭 HTTP 状态粗判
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
        // 百度等平台的压缩响应会导致 undici 解压失败（incorrect header check），demo 统一禁用压缩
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
      return { verdict: 'invalid', reason: `夸克接口: ${tokenJson?.message || `错误码 ${tokenJson?.code}`}` }
    }
    // token 通过说明分享存在；再请求 detail（GET，_fetch_share=1 返回 share 元信息）拿分享标题，作为"实际内容"证据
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

// ---------- 主判定流程 ----------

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

  // 2.1 风控/验证页 → 无法判定（不能当失效处理）
  const risk = matchFirst(html, rule.riskTexts)
  if (risk) {
    return { ...base, reason: `触发风控/验证页（命中文案「${risk}」）`, elapsedMs: Date.now() - startedAt }
  }

  // 2.2 失效文案
  const invalid = matchFirst(html, rule.invalidTexts)
  if (invalid) {
    return { ...base, verdict: 'invalid', reason: `命中失效文案「${invalid}」`, elapsedMs: Date.now() - startedAt }
  }

  // 2.3 有效特征（提取码页 = 分享存在；仅对配了 validTexts 的平台生效）
  const valid = matchFirst(html, rule.validTexts) || matchFirst(base.title || '', rule.validTexts)
  if (valid) {
    return { ...base, verdict: 'valid', reason: `命中有效特征「${valid}」`, elapsedMs: Date.now() - startedAt }
  }

  // 2.4 兜底
  const hint = rule.platform === 'OTHER'
    ? 'demo 未适配该平台内容解析，仅凭 HTTP 状态无法判定'
    : '页面无特征文案（可能为纯前端渲染），建议人工核验'
  return { ...base, reason: hint, elapsedMs: Date.now() - startedAt }
}

// ---------- DB 批量模式（只读） ----------

async function loadCrawlLinksFromDb(limit: number): Promise<{ url: string; title: string }[]> {
  const dotenv = backendRequire('dotenv')
  dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
  const { Sequelize } = backendRequire('sequelize')
  const seq = new Sequelize(
    process.env.DATABASE_NAME,
    process.env.USER_NAME,
    process.env.DATABASE_PASSWORD,
    { dialect: 'mysql', host: process.env.DATABASE_HOST || '127.0.0.1', port: Number(process.env.DATABASE_PORT) || 3306, logging: false },
  )
  try {
    // Sequelize 原生 query 返回 [结果集, metadata]，需解构
    const [rows]: any[] = await seq.query(
      `SELECT title, url FROM share WHERE sourceType = 'crawl' AND deletedAt IS NULL ORDER BY createdAt DESC LIMIT ?`,
      { replacements: [limit] },
    )
    return rows.map(r => ({ url: r.url, title: r.title }))
  } finally {
    await seq.close()
  }
}

// ---------- CLI ----------

const DEMO_LINKS = [
  'https://pan.quark.cn/s/demoInvalidLink00',   // 编造 → 预期 invalid（夸克接口报"分享不存在"）
  'https://pan.baidu.com/s/1demoInvalidLink00', // 编造 → 预期 invalid（百度失效页文案）
  'https://www.lanzoup.com/demoinvalid',        // 编造 → 预期 invalid（蓝奏"文件不存在"或链接错误）
]

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const asJson = args.includes('--json')
  const jsonIndex = args.indexOf('--json')
  if (jsonIndex >= 0) args.splice(jsonIndex, 1)

  let targets: string[] = []

  if (args[0] === '--demo') {
    targets = DEMO_LINKS
  } else if (args[0] === '--db') {
    const limit = Number(args[1]) > 0 ? Number(args[1]) : 10
    console.log(`[DB] 从 share 表读取最近 ${limit} 条 crawl 链接（只读）...`)
    const rows = await loadCrawlLinksFromDb(limit)
    targets = rows.map(r => r.url)
    if (targets.length === 0) console.log('[DB] share 表无 crawl 来源链接，结束')
  } else {
    targets = args.filter(Boolean)
  }

  if (targets.length === 0) {
    console.log('用法: npx tsx ../../../.temp/check-pan-link.ts <url> [url2 ...] | --demo | --db [N] [--json]')
    process.exitCode = 1
    return
  }

  // 逐条串行请求，避免触发各平台风控
  const results: VerifyResult[] = []
  for (const url of targets) {
    process.stdout.write(`检测中: ${url} ... `)
    const result = await verifyLink(url)
    results.push(result)
    console.log(result.verdict)
    await new Promise(r => setTimeout(r, 800)) // 礼貌间隔
  }

  if (asJson) {
    console.log(JSON.stringify(results, null, 2))
  } else {
    console.log('\n========== 检测报告 ==========')
    for (const r of results) {
      const mark = r.verdict === 'valid' ? '[有效]' : r.verdict === 'invalid' ? '[失效]' : '[未知]'
      console.log(`${mark} ${r.platform}  ${r.url}`)
      console.log(`       依据: ${r.reason}`)
      if (r.title) console.log(`       内容: ${r.title}`)
      if (r.httpStatus) console.log(`       HTTP: ${r.httpStatus}  耗时 ${r.elapsedMs}ms`)
    }
    const count = (v: Verdict) => results.filter(r => r.verdict === v).length
    console.log('\n========== 汇总 ==========')
    console.log(`有效 ${count('valid')} / 失效 ${count('invalid')} / 未知 ${count('unknown')}，共 ${results.length} 条`)
  }
}

main().catch(err => {
  console.error('脚本执行失败:', err?.message || err)
  process.exitCode = 1
})
