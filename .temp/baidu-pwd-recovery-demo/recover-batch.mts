/**
 * 百度无码链接提取码找回——批量执行（需求文档 §6 方向 A）
 *
 * 流程：库内全部「活着 & 无码 & 百度」→ UAPI 两线搜索（标题+提取码词 / 反搜盘链 URL，
 *      query 结果跨行共享缓存省配额）→ 正文按 220 字窗 + 同行/方向评分配对候选码
 *      → 百度 verify 实证（errno=0 才认）→ 回填 share.extractCode（仅此一个字段）
 *
 * 安全阀：
 *  - UAPI 429 = 免费层日限额，立即熔断本轮（报告记录 skipFrom）
 *  - verify 风控（errno -20/-62）= 熔断当日剩余验证（需求 §7：风控不等于码错，不误杀）
 *  - UAPI 500 服务端波动：单 query 最多重试 3 次
 *  - verify 间隔 ≥1.5s，单条资源最多验证 4 个候选码
 *
 * 用法：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/baidu-pwd-recovery-demo/recover-batch.mts [--limit N] [--dry-run] [--id <shareId>]
 *
 * 产物：控制台汇总 + batch-report-<时间戳>.json（与本脚本同目录）
 */
const { default: dotenv } = await import('file:///R:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///R:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default
dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

// ---------- 参数 ----------
const args = process.argv.slice(2)
const argOf = (flag: string) => {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}
const LIMIT = argOf('--limit') ? Number(argOf('--limit')) : Infinity
const DRY_RUN = args.includes('--dry-run')
const ONLY_ID = argOf('--id')

// ---------- 常量 ----------
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const UAPI_SEARCH_INTERVAL_MS = 2000   // 免费层限速
const VERIFY_INTERVAL_MS = 1600        // 需求 §7：verify 间隔 ≥1.5s 防风控
const CODE_WINDOW_RADIUS = 220         // 与 panLinkExtractor 正文配对窗一致
const CODE_BEFORE_PENALTY = 40
const CODE_CROSS_LINE_PENALTY = 100
const MAX_VERIFY_PER_TARGET = 4
const CODE_PATTERNS: RegExp[] = [
  /(?:提取码|访问码|取件码|密\s*码)[：:=\s]*([0-9a-zA-Z]{4,8})(?![0-9a-zA-Z])/gi,
  /[?&]pwd=([0-9a-zA-Z]{4,8})(?![0-9a-zA-Z])/gi
]

interface Target { id: string; url: string; title: string; searchQuery: string | null }
interface Candidate { code: string; from: string }
type Outcome = 'recovered' | 'page-no-code' | 'no-index-page' | 'search-failed' | 'verify-exhausted' | 'skipped-quota' | 'skipped-risk-abort' | 'skipped-limit'

const extractSurl = (url: string) => url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/)?.[1] || null

// ---------- DB ----------
async function connect() {
  return mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
}

async function loadTargets(conn: any): Promise<Target[]> {
  let sql = `
    SELECT id, url, COALESCE(NULLIF(title,''), searchQuery) AS title, searchQuery
    FROM share
    WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode = '')
      AND url LIKE '%pan.baidu.com%' AND linkStatus = 1`
  const params: any[] = []
  if (ONLY_ID) { sql += ' AND id = ?'; params.push(ONLY_ID) }
  sql += ' ORDER BY createdAt DESC'
  const [rows]: any = await conn.query(sql, params)
  return rows
}

async function loadUapiConfig() {
  const conn = await connect()
  const [rows]: any = await conn.query(`SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'`)
  await conn.end()
  const uapi = (JSON.parse(rows[0].configValue) as any[]).find((p: any) => p.type === 'uapi')
  if (!uapi?.config?.apiKey) throw new Error('cron_config 中 uapi provider config.apiKey 缺失')
  return { apiKey: uapi.config.apiKey as string, baseUrl: (uapi.config.baseUrl as string) || 'https://uapis.cn/api/v1/search/aggregate' }
}

// ---------- UAPI 搜索（429 熔断 / 500 重试） ----------
class QuotaAbort extends Error {}
class RiskAbort extends Error {}

async function searchPages(query: string, apiKey: string, baseUrl: string): Promise<{ title: string; url: string; content: string }[]> {
  let lastErr: Error | null = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ query, limit: 10, page: 1, fetch_full: true }),
        signal: AbortSignal.timeout(30000)
      })
      if (res.status === 429) throw new QuotaAbort('UAPI 429 日限额')
      if (!res.ok) throw new Error(`UAPI HTTP ${res.status}`)
      const json: any = await res.json()
      const list = json.data?.results ?? json.results ?? []
      return list.map((it: any) => ({ title: it.title || '', url: it.url || '', content: it.full_content || it.snippet || '' }))
    } catch (e: any) {
      if (e instanceof QuotaAbort) throw e
      lastErr = e
      if (attempt < 3) await sleep(3000)
    }
  }
  throw lastErr!
}

// ---------- 正文配对（与 panLinkExtractor.extractCodeAroundIndex 同规则） ----------
function bestCodeNear(content: string, anchorIndex: number, anchorLength: number): string | null {
  const start = Math.max(0, anchorIndex - CODE_WINDOW_RADIUS)
  const end = Math.min(content.length, anchorIndex + anchorLength + CODE_WINDOW_RADIUS)
  const window = content.slice(start, end)
  const anchorPos = anchorIndex - start
  const anchorEndPos = anchorPos + anchorLength
  let best: { code: string; score: number } | null = null
  for (const pattern of CODE_PATTERNS) {
    pattern.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = pattern.exec(window))) {
      const codePos = m.index + m[0].indexOf(m[1])
      const between = codePos < anchorPos ? window.slice(codePos, anchorPos) : window.slice(anchorEndPos, codePos)
      const distance = Math.abs(codePos - (codePos < anchorPos ? anchorPos : anchorEndPos))
      const score = distance + (codePos < anchorPos ? CODE_BEFORE_PENALTY : 0) + (between.includes('\n') ? CODE_CROSS_LINE_PENALTY : 0)
      if (!best || score < best.score) best = { code: m[1], score }
    }
  }
  return best?.code ?? null
}

/** 收录页正文里配对目标 surl 的候选码（surl 每处出现各配一次，多来源去重） */
function pairCandidates(content: string, surl: string, fromUrl: string, out: Candidate[], seen: Set<string>) {
  let idx = content.indexOf(surl)
  while (idx >= 0) {
    const code = bestCodeNear(content, idx, surl.length)
    if (code && !seen.has(code)) { seen.add(code); out.push({ code, from: fromUrl }) }
    idx = content.indexOf(surl, idx + 1)
  }
}

// ---------- 百度 verify（干净会话 init → verify，errno=0 即命中） ----------
async function baiduVerify(url: string, passcode: string): Promise<{ errno: number | null; note: string }> {
  const surl = extractSurl(url)
  if (!surl) return { errno: null, note: 'surl 解析失败' }
  try {
    const initRes = await fetch(`https://pan.baidu.com/share/init?surl=${surl}`, {
      headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' },
      redirect: 'follow',
      signal: AbortSignal.timeout(15000)
    })
    await initRes.arrayBuffer()
    const initCookies = ((initRes.headers as any).getSetCookie?.() || [])
      .map((sc: string) => sc.split(';')[0])
      .filter((pair: string) => pair.includes('=') && !pair.endsWith('='))
    const cookieHeader = initCookies.join('; ')
    const vres = await fetch(`https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}`, {
      method: 'POST',
      headers: {
        'user-agent': DESKTOP_UA,
        'content-type': 'application/x-www-form-urlencoded',
        referer: `https://pan.baidu.com/s/1${surl}`,
        ...(cookieHeader ? { cookie: cookieHeader } : {})
      },
      body: `pwd=${encodeURIComponent(passcode)}`,
      signal: AbortSignal.timeout(15000)
    })
    const vj: any = await vres.json().catch(() => null)
    if (!vj) return { errno: null, note: 'verify 响应非 JSON' }
    return { errno: vj.errno, note: `errno=${vj.errno}` }
  } catch (e: any) {
    return { errno: null, note: `网络异常: ${String(e?.message || e).slice(0, 80)}` }
  }
}

// ---------- 主流程 ----------
async function main() {
  const conn = await connect()
  const all = await loadTargets(conn)
  const targets = ONLY_ID ? all : all.slice(0, Number.isFinite(LIMIT) ? LIMIT : undefined)
  console.log(`目标 ${targets.length}/${all.length} 条${DRY_RUN ? '（dry-run，不回填）' : ''}`)
  const { apiKey, baseUrl } = await loadUapiConfig()

  const queryCache = new Map<string, { title: string; url: string; content: string }[] | null>()
  const report: any = { startedAt: new Date().toISOString(), dryRun: DRY_RUN, rows: [], totals: {} }
  const counters: Record<string, number> = {}
  const bump = (k: string) => { counters[k] = (counters[k] || 0) + 1 }
  let quotaAborted = false
  let riskAborted = false

  for (const [ti, t] of targets.entries()) {
    const surl = extractSurl(t.url)
    const row: any = { id: t.id, url: t.url, title: t.title, outcome: '', candidates: [] }
    if (!surl) { row.outcome = 'search-failed'; row.note = 'surl 解析失败'; report.rows.push(row); bump(row.outcome); continue }
    if (quotaAborted) { row.outcome = 'skipped-quota'; report.rows.push(row); bump(row.outcome); continue }
    if (riskAborted) { row.outcome = 'skipped-risk-abort'; report.rows.push(row); bump(row.outcome); continue }
    if (ti >= LIMIT) { row.outcome = 'skipped-limit'; report.rows.push(row); bump(row.outcome); continue }

    const cleanTitle = (t.title || '').replace(/[：:].*$/, '').trim()
    const queries = [...(cleanTitle ? [`${cleanTitle} 百度网盘 提取码`] : []), t.url]
    const candidates: Candidate[] = []
    const seenCode = new Set<string>()
    let hitsWithSurl = 0
    let searchOkCount = 0

    for (const q of queries) {
      let hits = queryCache.get(q)
      if (hits === undefined) {
        try {
          hits = await searchPages(q, apiKey, baseUrl)
        } catch (e: any) {
          if (e instanceof QuotaAbort) { quotaAborted = true; hits = null } else hits = null
          queryCache.set(q, null)
          if (quotaAborted) break
        }
        if (hits) { queryCache.set(q, hits); await sleep(UAPI_SEARCH_INTERVAL_MS) }
      }
      if (!hits) continue
      searchOkCount++
      for (const hit of hits) {
        if (!hit.content.includes(surl) && !hit.url.includes(surl)) continue
        hitsWithSurl++
        pairCandidates(hit.content, surl, hit.url, candidates, seenCode)
      }
      if (candidates.length) break // 拿到候选码就不再烧下一条 query
    }

    row.queries = queries
    row.hitPages = hitsWithSurl
    row.candidates = candidates
    if (quotaAborted && !candidates.length) { row.outcome = 'skipped-quota'; report.rows.push(row); bump(row.outcome); continue }
    if (!hitsWithSurl) {
      // 搜索全部失败与确无收录页分开计（影响命中率口径）
      row.outcome = searchOkCount === 0 ? 'search-failed' : 'no-index-page'
      report.rows.push(row); bump(row.outcome); console.log(`[${ti + 1}/${targets.length}] ${t.title?.slice(0, 20)} ${row.outcome === 'search-failed' ? '搜索失败' : '无收录页'}`)
      continue
    }
    if (!candidates.length) { row.outcome = 'page-no-code'; report.rows.push(row); bump(row.outcome); console.log(`[${ti + 1}/${targets.length}] ${t.title?.slice(0, 20)} 收录页无配对码`); continue }

    let recovered: Candidate | null = null
    let tried = 0
    for (const c of candidates) {
      if (tried >= MAX_VERIFY_PER_TARGET) break
      tried++
      const v = await baiduVerify(t.url, c.code)
      row.candidates.find((x: any) => x.code === c.code).verified = v.note
      if (v.errno === 0) { recovered = c; break }
      if (v.errno === -20 || v.errno === -62) {
        riskAborted = true
        row.note = `verify 风控（${v.note}），熔断剩余验证`
        break
      }
      await sleep(VERIFY_INTERVAL_MS)
    }

    if (recovered) {
      row.outcome = 'recovered'
      row.recoveredCode = recovered.code
      row.recoveredFrom = recovered.from
      if (!DRY_RUN) {
        // 验收标准：回填只更新 extractCode，且仅覆盖仍无码的行
        await conn.query(`UPDATE share SET extractCode = ? WHERE id = ? AND (extractCode IS NULL OR extractCode = '')`, [recovered.code, t.id])
      }
      console.log(`[${ti + 1}/${targets.length}] ✅ ${t.title?.slice(0, 20)} 找回码 ${recovered.code}${DRY_RUN ? '（dry-run 未回填）' : ' 已回填'}`)
    } else {
      row.outcome = riskAborted ? 'skipped-risk-abort' : 'verify-exhausted'
      if (riskAborted) row.note = row.note || '前置资源触发光控，本条未验证'
      console.log(`[${ti + 1}/${targets.length}] ❌ ${t.title?.slice(0, 20)} 候选码 ${candidates.length} 个均未通过`)
    }
    report.rows.push(row)
    bump(row.outcome)
    if (riskAborted) break
  }

  // 既有目标里未跑到的（quota/risk 熔断后剩余）补记
  for (const t of targets.slice(report.rows.length)) {
    const row: any = { id: t.id, url: t.url, title: t.title, outcome: riskAborted ? 'skipped-risk-abort' : 'skipped-quota' }
    report.rows.push(row)
    bump(row.outcome)
  }

  await conn.end()
  report.finishedAt = new Date().toISOString()
  report.totals = { targets: targets.length, ...counters }
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12)
  const { writeFileSync } = await import('node:fs')
  const reportPath = new URL(`./batch-report-${stamp}.json`, import.meta.url).pathname.replace(/^\/([A-Za-z]):/, '$1:')
  writeFileSync(reportPath, JSON.stringify(report, null, 2))

  console.log('\n=== 批量找回汇总 ===')
  console.log(`目标 ${targets.length} | 找回 ${counters['recovered'] || 0} | 收录页无码 ${counters['page-no-code'] || 0} | 无收录页 ${counters['no-index-page'] || 0} | 验证未过 ${counters['verify-exhausted'] || 0} | 限额跳过 ${counters['skipped-quota'] || 0} | 风控跳过 ${counters['skipped-risk-abort'] || 0}`)
  console.log(`命中率（找回/目标）: ${targets.length ? Math.round(((counters['recovered'] || 0) / targets.length) * 100) : 0}%`)
  console.log(`报告: ${reportPath}${DRY_RUN ? '（dry-run 未回填任何数据）' : ''}`)
}

main().catch(e => { console.error('批量任务失败:', e?.message || e); process.exit(1) })
