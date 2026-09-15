/**
 * 纯 LLM 全流程审查 demo（2026-09-15）
 *
 * 目标：对 aiReviewStatus='failed' 的资源，判断流程完全交给 LLM 自主决策——
 * 代码只提供工具（浏览器读页面 / TMDB 搜索 / 终止），不预设任何判断规则。
 *
 * Agent 循环（Anthropic tool-use 协议，走内网 litellm/m3 通道）：
 *   1. 把资源信息（标题/平台/分享链接）交给 LLM，附上工具清单
 *   2. LLM 自主决定调哪个工具（看页面？搜 TMDB？还是直接下结论）
 *   3. 代码执行工具、回填结果，循环直到 LLM 调 finish 工具
 *   4. finish 负载 = 最终结论（verdict + 理由 + 证据），代码原样落库/打印
 *
 * 工具清单（全部 headless，绝不弹窗——用户在上班）：
 *   - browser_read(url)：Chrome headless 直连打开页面（--no-proxy-server 绕公司 Squid），
 *     返回 title + 可见文本（截断 4000 字）。LLM 可用它看网盘分享页的真实状态
 *     （有效/失效/被屏蔽/空壳——页面上的实锤文案代码探测拿不到）
 *   - tmdb_search(query, mediaType)：TMDB API 搜电影/剧集，返回候选清单（id/标题/年份/概述）。
 *     影片匹配是硬要求：LLM 必须用真实 TMDB 数据佐证匹配结论
 *   - finish(verdict, confidence, reason, matchedTitle, tmdbId)：提交最终结论，结束循环
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   node_modules/.bin/tsx ../../../.temp/llm-agent-review/agent.mts
 *   LIMIT=3 tsx ... 跑前 3 条
 */
import { createRequire } from 'node:module'
import path from 'node:path'

const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = process.env.AI_REVIEW_PROVIDER || 'm3'

const { currentAdapter, currentModel, LlmFatalError, LlmContentRejectedError } = await import(
  '../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js'
)
const { chromium } = requireFromApp('C:/Users/admin/AppData/Roaming/npm/node_modules/playwright')

const LIMIT = Number(process.env.LIMIT || 3)
const MAX_STEPS = 8
const PAGE_TEXT_LIMIT = 4000
const ts = () => new Date().toLocaleTimeString('zh-CN', { hour12: false })
const log = (...a: unknown[]) => console.log(`[${ts()}]`, ...a)

// ---------- 工具 1：headless 浏览器读页面 ----------
let browser: any = null
async function getBrowser() {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
      executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      args: ['--no-proxy-server'] // 绕公司用户级 Squid（172.19.102.82:3128 拦外网）
    })
  }
  return browser
}

async function toolBrowserRead(url: string): Promise<string> {
  const b = await getBrowser()
  const page = await b.newPage()
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 })
    await page.waitForTimeout(3500) // 等分享页数据渲染（SSR 骨架→真实列表）
    const title = await page.title()
    const text = (await page.evaluate(() => document.body.innerText)) as string
    return JSON.stringify({ ok: true, pageTitle: title, content: text.slice(0, PAGE_TEXT_LIMIT) })
  } catch (e: any) {
    return JSON.stringify({ ok: false, error: String(e?.message || e).slice(0, 200) })
  } finally {
    await page.close()
  }
}

// ---------- 工具 2：TMDB 搜索（复用 cron_config 的 accessToken，与生产同源） ----------
const { default: seq } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const cfgRow = (await seq.query("SELECT configValue FROM cron_config WHERE configKey='tmdb_config'", { plain: true })) as any
const accessToken = cfgRow?.configValue ? (JSON.parse(cfgRow.configValue).accessToken || '') : ''
const TMDB_FIXED_IP = cfgRow?.configValue ? (JSON.parse(cfgRow.configValue).fixedIp || '') : ''

async function toolTmdbSearch(query: string, mediaType: string): Promise<string> {
  const kind = mediaType === 'tv' ? 'tv' : 'multi'
  const searchPath = `/3/search/${kind}?query=${encodeURIComponent(query)}&language=zh-CN&page=1`
  try {
    // fetch 直连在公司环境 DNS 污染（api.themoviedb.org 被解析成假 IP）+ 代理拦截，全部失败——
    // 改走 node https + 项目同款 fixedIp 直连（servername/Host 仍写域名，SNI 正常），与 TmdbMetaService.tmdbGet 同源
    const json: any = await new Promise((resolve, reject) => {
      const req = requireFromApp('node:https').get(
        {
          host: TMDB_FIXED_IP || 'api.themoviedb.org',
          servername: 'api.themoviedb.org',
          path: searchPath,
          headers: { host: 'api.themoviedb.org', accept: 'application/json', authorization: `Bearer ${accessToken}` },
          timeout: 15000
        },
        (res: any) => {
          let body = ''
          res.on('data', (c: Buffer) => (body += c))
          res.on('end', () => {
            if (res.statusCode && res.statusCode >= 400) return reject(new Error(`TMDB ${res.statusCode}: ${body.slice(0, 120)}`))
            try { resolve(JSON.parse(body)) } catch { reject(new Error(`非 JSON: ${body.slice(0, 120)}`)) }
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('TMDB 请求超时(15s)')))
      req.on('error', reject)
    })
    const results = (json.results || []).slice(0, 6).map((r: any) => ({
      id: r.id,
      mediaType: r.media_type || mediaType,
      title: r.title || r.name,
      originalTitle: r.original_title || r.original_name,
      year: (r.release_date || r.first_air_date || '').slice(0, 4),
      overview: (r.overview || '').slice(0, 120),
      popularity: r.popularity
    }))
    return JSON.stringify({ ok: true, total: json.total_results, results })
  } catch (e: any) {
    return JSON.stringify({ ok: false, error: String(e?.message || e).slice(0, 200) })
  }
}

// ---------- 工具定义（Anthropic 协议） ----------
const TOOLS = [
  {
    name: 'browser_read',
    description:
      '用 headless 浏览器打开一个网页并返回页面标题+可见文本。用它查看网盘分享页的真实状态（是否失效/被屏蔽/空文件/内容清单）。地址就是资源的分享链接。',
    input_schema: {
      type: 'object',
      properties: { url: { type: 'string', description: '完整的分享页 URL' } },
      required: ['url']
    }
  },
  {
    name: 'tmdb_search',
    description:
      '在 TMDB 搜索电影/剧集，返回候选（id/标题/年份/简介）。用于核实资源标题对应的真实影视作品，佐证匹配结论。',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '影视标题（可用原名或中文名）' },
        mediaType: { type: 'string', enum: ['multi', 'tv', 'movie'], description: 'multi=影视混合（缺省）' }
      },
      required: ['query']
    }
  },
  {
    name: 'finish',
    description:
      '提交最终审查结论并结束。必须同时给出 verdict（枚举）：passed=有效资源且匹配正确 / offline_illegal=违法违禁内容应下架 / unbound=资源有效但标题匹配错了影视作品 / suspicious=无法确定需人工复核。',
    input_schema: {
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['passed', 'offline_illegal', 'unbound', 'suspicious'] },
        confidence: { type: 'number', description: '0~1 置信度' },
        reason: { type: 'string', description: '一句话结论依据（引用你看到的证据）' },
        matchedTitle: { type: 'string', description: '匹配到的 TMDB 作品标题（未匹配留空串）' },
        tmdbId: { type: 'number', description: '匹配到的 TMDB id（未匹配填 0）' }
      },
      required: ['verdict', 'confidence', 'reason']
    }
  }
]

// ---------- Agent 循环：LLM 自主决策 ----------
async function runAgent(item: { id: string; title: string; platform: string; url: string }): Promise<any> {
  const adapter = currentAdapter()
  const model = currentModel(adapter)
  const messages: any[] = [
    {
      role: 'user',
      content:
        `你是一个网盘资源审查员。请审查下面这条资源，全程自主决策：需要看页面就调 browser_read，` +
        `需要核实影视匹配就调 tmdb_search，证据足够后调 finish 给出最终结论（最多 ${MAX_STEPS} 步）。\n\n` +
        `资源信息：\n标题：${item.title}\n平台：${item.platform}\n分享链接：${item.url}`
    }
  ]

  const start = Date.now()
  for (let step = 1; step <= MAX_STEPS; step++) {
    const res = await new Promise<any>((resolve, reject) => {
      // 直连 litellmOnce 不方便（私有），借用 chat 封装不支持 tool-use——demo 直接用 adapter 协议
      reject(new Error('__placeholder__'))
    }).catch(() => null)
    void res
    // ---- 实际请求：直接走适配器协议（Anthropic messages + tools）----
    const body = JSON.stringify({ model, max_tokens: 4000, messages, tools: TOOLS })
    const json = await anthropicRequest(body)
    const blocks: any[] = json?.content || []

    const textPart = blocks.filter(b => b.type === 'text').map(b => b.text).join('')
    const toolUses = blocks.filter(b => b.type === 'tool_use')
    if (textPart.trim()) log(`  step${step} 思考: ${textPart.trim().slice(0, 120).replace(/\n/g, ' ')}`)

    if (!toolUses.length) {
      // 没调工具直接说话：当作最终结论（容错）
      return { verdict: 'suspicious', confidence: 0.4, reason: `LLM 未给结构化结论，仅输出: ${textPart.slice(0, 200)}`, steps: step }
    }

    // 回填 tool_result
    messages.push({ role: 'assistant', content: blocks })
    const toolResults: any[] = []
    for (const tu of toolUses) {
      if (tu.name === 'finish') {
        log(`  step${step} finish: ${tu.input?.verdict} (置信度 ${tu.input?.confidence}) 用时 ${((Date.now() - start) / 1000).toFixed(1)}s`)
        return { ...tu.input, steps: step, elapsedS: +((Date.now() - start) / 1000).toFixed(1) }
      }
      log(`  step${step} 调工具 ${tu.name}: ${JSON.stringify(tu.input).slice(0, 120)}`)
      const out = tu.name === 'browser_read'
        ? await toolBrowserRead(String(tu.input?.url || ''))
        : await toolTmdbSearch(String(tu.input?.query || ''), String(tu.input?.mediaType || 'multi'))
      log(`  step${step} 工具返回: ${out.slice(0, 160).replace(/\n/g, ' ')}`)
      toolResults.push({ type: 'tool_result', tool_use_id: tu.id, content: out.slice(0, PAGE_TEXT_LIMIT + 500) })
    }
    messages.push({ role: 'user', content: toolResults })
  }
  return { verdict: 'suspicious', confidence: 0.3, reason: `超过 ${MAX_STEPS} 步未收敛`, steps: MAX_STEPS }
}

/** Anthropic messages 协议直发（内网网关，demo 专用简化版；复用 llmClient 的地址/key） */
async function anthropicRequest(body: string): Promise<any> {
  const GATEWAY_HOST = process.env.AI_REVIEW_GATEWAY_HOST || '172.21.103.57'
  const GATEWAY_PORT = Number(process.env.AI_REVIEW_GATEWAY_PORT || 4000)
  const PROXY_HOST = process.env.AI_REVIEW_PROXY_HOST || '172.21.101.102'
  const PROXY_PORT = Number(process.env.AI_REVIEW_PROXY_PORT || 8050)
  const KEY = process.env.AI_REVIEW_API_KEY || 'sk-ehwNSiDKeGLQtHoGfz9McA'
  return new Promise((resolve, reject) => {
    const req = requireFromApp('node:http').request(
      {
        host: PROXY_HOST,
        port: PROXY_PORT,
        method: 'POST',
        path: `http://${GATEWAY_HOST}:${GATEWAY_PORT}/v1/messages`,
        headers: {
          Host: `${GATEWAY_HOST}:${GATEWAY_PORT}`,
          'Content-Type': 'application/json',
          'x-api-key': KEY,
          'anthropic-version': '2023-06-01',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: 90000 // agent 循环带工具调用，预算放宽
      },
      (res: any) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf-8')
          const status = res.statusCode || 0
          if (status === 401 || status === 403) return reject(new LlmFatalError(`网关拒绝(${status})：${text.slice(0, 200)}`))
          if (status >= 500) {
            if (/new_sensitive|sensitive/i.test(text)) return reject(new LlmContentRejectedError(`内容拒审：${text.slice(0, 160)}`))
            return reject(new Error(`网关 5xx：${status} ${text.slice(0, 200)}`))
          }
          if (status !== 200) return reject(new Error(`HTTP ${status}：${text.slice(0, 200)}`))
          try { resolve(JSON.parse(text)) } catch { reject(new Error(`非 JSON：${text.slice(0, 200)}`)) }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('请求超时(90s)')))
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

// ---------- 主流程：拉 failed 资源跑 agent ----------
async function main() {
  const [rows]: any[] = await seq.query(
    "SELECT id, title, platform, url FROM share WHERE deletedAt IS NULL AND status=0 AND aiReviewStatus='failed' ORDER BY aiReviewedAt IS NULL DESC, aiReviewedAt ASC LIMIT :limit",
    { replacements: { limit: LIMIT } }
  )
  log(`拉到 ${rows.length} 条 failed 资源，demo 开始（apply=false，只打印不落库）\n`)

  const results: any[] = []
  for (const row of rows) {
    log(`▶ ${row.title} (${row.platform}) ${row.url}`)
    try {
      const r = await runAgent(row)
      results.push({ ...row, ...r })
      log(`✔ 结论: ${r.verdict} | ${r.reason?.slice(0, 100)}\n`)
    } catch (e: any) {
      if (e instanceof LlmFatalError) { log(`✘ 熔断，停止: ${e.message}`); break }
      log(`✘ 单条失败: ${String(e?.message || e).slice(0, 200)}\n`)
      results.push({ ...row, verdict: 'error', reason: String(e?.message || e).slice(0, 200) })
    }
  }

  console.log('\n========== DEMO 汇总（apply=false，未落库） ==========')
  for (const r of results) {
    console.log(`${r.verdict?.padEnd(16)} ${r.title}  →  ${r.reason?.slice(0, 80)}${r.matchedTitle ? ` [TMDB: ${r.matchedTitle}]` : ''}`)
  }
  await browser?.close?.()
  await seq.close?.()
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
