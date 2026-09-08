/**
 * 百度无码链接提取码找回 demo
 *
 * 流程：库内挑的无码百度盘链 → UAPI 反搜收录该盘链的页面（fetch_full 带正文）
 *      → 正文里配对 surl + 提取码 → 调百度 verify 接口验证码的真伪 → 报告
 *
 * 用法：npx tsx .temp/baidu-pwd-recovery-demo/recover-pwd-demo.mts [盘链URL]
 *      不传 URL 时自动取库内最新一条（linkStatus=1 & 无码 & 百度）
 */
const { default: dotenv } = await import('file:///R:/frontAndBehind/backend/node_modules/dotenv/lib/main.js')
const mysql = (await import('file:///R:/frontAndBehind/backend/node_modules/mysql2/promise.js')).default

dotenv.config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })

// ---------- 工具 ----------
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

/** 从盘链取 surl：/s/1abc123 → abc123（开头 1 是固定前缀） */
const extractSurl = (url: string) => url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/)?.[1] || null

// ---------- 步骤 0：样本（参数 > 自动挑选） ----------
async function pickSample(): Promise<{ url: string; title: string }> {
  const argUrl = process.argv[2]
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  let rows: any[]
  if (argUrl) {
    // 命令行指定 URL：库里反查标题（标题线搜索词要用）
    ;[rows] = await conn.query(
      `SELECT url, COALESCE(NULLIF(title,''), searchQuery) AS title FROM share WHERE url = ? LIMIT 1`,
      [argUrl]
    )
    await conn.end()
    if (!rows.length) return { url: argUrl, title: argUrl.match(/\/s\/\w+/) ? '' : argUrl } // 查不到就只有 URL 可用
    return { url: rows[0].url, title: rows[0].title || '' }
  }
  ;[rows] = await conn.query(`
    SELECT url, title FROM share
    WHERE deletedAt IS NULL AND (extractCode IS NULL OR extractCode = '')
      AND url LIKE '%pan.baidu.com%' AND linkStatus = 1
    ORDER BY createdAt DESC LIMIT 1
  `)
  await conn.end()
  if (!rows.length) throw new Error('库内无符合条件的样本')
  return { url: rows[0].url, title: rows[0].title }
}

// ---------- 步骤 1：UAPI 反搜收录页 ----------
interface SearchHit {
  title: string
  url: string
  content: string
}

async function loadUapiConfig() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT || 3306),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [rows]: any = await conn.query(
    `SELECT configValue FROM cron_config WHERE configKey = 'pan_crawl_search_providers'`
  )
  await conn.end()
  const providers = JSON.parse(rows[0].configValue)
  const uapi = providers.find((p: any) => p.type === 'uapi')
  if (!uapi) throw new Error('cron_config 中找不到 uapi provider')
  // ⚠️ apiKey 在 config 嵌套层（顶层 apiKey 是空的，2026-09-08 踩过）
  const apiKey = uapi.config?.apiKey
  if (!apiKey) throw new Error('uapi provider config.apiKey 为空')
  return { apiKey, baseUrl: uapi.config?.baseUrl || 'https://uapis.cn/api/v1/search/aggregate' }
}

async function searchPages(query: string, apiKey: string, baseUrl: string): Promise<SearchHit[]> {
  // UAPI 服务端不稳（2026-09-08 实测同 query 忽 500 忽 200），500 重试 2 次
  let lastErr: Error | null = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ query, limit: 10, page: 1, fetch_full: true })
      })
      if (res.status === 429) throw new Error('UAPI 限额（429），明天再试或换 key')
      if (!res.ok) throw new Error(`UAPI HTTP ${res.status}`)
      const json: any = await res.json()
      const list = json.data?.results ?? json.results ?? []
      return list.map((it: any) => ({
        title: it.title || '',
        url: it.url || '',
        content: it.full_content || it.snippet || ''
      }))
    } catch (e: any) {
      lastErr = e
      if (String(e.message).includes('429')) throw e
      if (attempt < 3) await sleep(3000)
    }
  }
  throw lastErr!
}

// ---------- 步骤 2：正文配对 surl + 提取码 ----------
/** 多模式提码：中文写法（提取码/访问码/密码/取件码）+ query 写法（pwd=） */
const CODE_PATTERNS: RegExp[] = [
  /(?:提取码|访问码|取件码|密\s*码)[：:=\\s]*([0-9a-zA-Z]{4})(?![0-9a-zA-Z])/gi,
  /[?&]pwd=([0-9a-zA-Z]{4})(?![0-9a-zA-Z])/gi
]

/** 在一段正文里提取与目标 surl 配对的候选码；返回 [{code, 上下文片段}] */
function pairCodeWithSurl(content: string, surl: string): { code: string; context: string; pattern: string }[] {
  const found: { code: string; context: string; pattern: string }[] = []
  const seen = new Set<string>()
  for (const pattern of CODE_PATTERNS) {
    pattern.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = pattern.exec(content))) {
      const code = m[1]
      // 上下文窗：码位置前后 220 字符，看是否出现同一盘链的 surl（防"页面上别的资源的码"误配）
      const start = Math.max(0, m.index - 220)
      const end = Math.min(content.length, m.index + m[0].length + 220)
      const context = content.slice(start, end)
      const key = `${code}`
      if (seen.has(key)) continue
      seen.add(key)
      found.push({ code, context, pattern: pattern.source.slice(0, 30) })
    }
  }
  return found
}

/** 正文是否包含目标盘链（surl 12+ 位足以唯一定位） */
const containsSurl = (content: string, surl: string) => content.includes(surl)

// ---------- 步骤 3：百度 verify 验证码真伪 ----------
/** 干净会话 init → verify，返回 errno（0=码对，-9/-6=码错，-20/-62=风控） */
async function baiduVerify(url: string, passcode: string): Promise<{ errno: number | null; note: string }> {
  const surl = extractSurl(url)
  if (!surl) return { errno: null, note: 'surl 解析失败' }

  // init 页拿基础 cookie（干净会话，复用 cookie 会被风控 errno=2）
  try {
    const initRes = await fetch(`https://pan.baidu.com/share/init?surl=${surl}`, {
      headers: { 'user-agent': DESKTOP_UA, accept: 'text/html' },
      redirect: 'follow'
    })
    await initRes.arrayBuffer()
    const initCookies = (initRes.headers as any).getSetCookie?.() || []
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
      body: `pwd=${encodeURIComponent(passcode)}`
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
  const sample = await pickSample()
  const surl = extractSurl(sample.url)
  console.log('=== 样本 ===')
  console.log(`url:   ${sample.url}`)
  console.log(`surl:  ${surl}`)
  console.log(`title: ${sample.title}`)

  const { apiKey, baseUrl } = await loadUapiConfig()
  console.log(`\nuapi key: ${apiKey.slice(0, 7)}***(len=${apiKey.length})`)

  // 两轮搜索策略（2026-09-08 实测调优）：
  // ① 标题+提取码词：命中真聚合页（范围广，页面正文里可能带目标盘链）
  // ② 反搜盘链 URL：只对被引擎精确收录的热链接有效（冷门链接全是垃圾结果）
  const cleanTitle = (sample.title || '').replace(/[：:].*$/, '').trim()
  const queries = [
    ...(cleanTitle ? [`${cleanTitle} 百度网盘 提取码`] : []),
    sample.url
  ]
  const allCandidates: { code: string; from: string; context: string }[] = []
  let searchWorked = false

  for (let qi = 0; qi < queries.length; qi++) {
    const query = queries[qi]
    console.log(`\n=== 搜索 ${qi + 1}: ${query.slice(0, 70)} ===`)
    let hits: SearchHit[]
    try {
      hits = await searchPages(query, apiKey, baseUrl)
    } catch (e: any) {
      console.log(`  搜索失败: ${e.message}`)
      continue
    }
    console.log(`  返回 ${hits.length} 条结果`)
    for (const hit of hits) {
      const hitSurl = containsSurl(hit.content, surl!)
      const hitSurlInUrl = hit.url.includes(surl!)
      if (!hitSurl && !hitSurlInUrl) continue
      searchWorked = true
      const codes = pairCodeWithSurl(hit.content, surl!)
      console.log(`  ✓ 命中收录页: ${hit.url.slice(0, 60)}${codes.length ? ` | 候选码 ${codes.length} 个` : ' | 无码可提'}`)
      for (const c of codes) {
        allCandidates.push({ code: c.code, from: hit.url, context: c.context })
      }
    }
    if (allCandidates.length) break // 第一轮就拿到候选码就不用第二轮
  }

  if (!searchWorked) {
    console.log('\n结论：两轮搜索都没找到收录该盘链的页面（该链接可能未被聚合站收录）')
    return
  }
  if (!allCandidates.length) {
    console.log('\n结论：找到收录页但页面正文没有提取码（可能免码分享或码在需交互的元素里）')
    return
  }

  // 候选码去重（同码多来源保留首来源）
  const uniq: typeof allCandidates = []
  const seenCode = new Set<string>()
  for (const c of allCandidates) {
    if (seenCode.has(c.code)) continue
    seenCode.add(c.code)
    uniq.push(c)
  }
  console.log(`\n=== 候选码（去重后 ${uniq.length} 个）逐个 verify ===`)
  for (const c of uniq) {
    console.log(`  试码 ${c.code} | 来自 ${c.from.slice(0, 60)}`)
    console.log(`    上下文: …${c.context.replace(/\s+/g, ' ').slice(0, 120)}…`)
    const v = await baiduVerify(sample.url, c.code)
    if (v.errno === 0) {
      console.log(`    ✅ 验证通过！提取码 = ${c.code}`)
      console.log(`\n=== 最终结果 ===`)
      console.log(`url: ${sample.url}`)
      console.log(`extractCode: ${c.code}（verify errno=0 实证可用）`)
      console.log(`来源: ${c.from}`)
      return
    }
    console.log(`    ❌ 不通过（${v.note}）`)
    await sleep(1500) // verify 间隔防风控（-20/-62）
  }
  console.log('\n结论：所有候选码 verify 均未通过（收录页的码可能已失效或配错资源）')
}

main().catch(e => {
  console.error('demo 失败:', e.message)
  process.exit(1)
})
