/**
 * 知乎搜索 API 可行性探测（2026-09-08）
 *
 * 依次实测 4 种形态，打印 status / 关键头 / 响应体摘要：
 *   A. 首页 GET            —— 收集 Set-Cookie（重点 d_c0，游客标识）
 *   B. search_v3 裸请求     —— 无 cookie 无签名，确认基线拦截
 *   C. search_v3 + cookie  —— 带游客 d_c0，验证免签名可行性（demo 核心问题）
 *   D. 搜索页 HTML /search  —— 兜底：匿名 HTML 是否可解析（DDG 模式）
 *
 * 运行：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/zhihu-search-demo/probe-zhihu.mts
 */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const QUERY = encodeURIComponent('流浪地球 网盘')
const SEARCH_API = `https://www.zhihu.com/api/v4/search_v3?t=general&q=${QUERY}&correction=1&offset=0&limit=10&search_source=Normal&vertical=&sort=`
const SEARCH_HTML = `https://www.zhihu.com/search?q=${QUERY}&type=content`

const baseHeaders: Record<string, string> = {
  'user-agent': UA,
  accept: 'text/html,application/xhtml+xml,application/json',
  'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8'
}

/** 从 Set-Cookie 数组拼 cookie 串，并单独抽出 d_c0 */
function collectCookies(res: Response): { cookie: string; d_c0: string | null } {
  const raw: string[] =
    typeof (res.headers as any).getSetCookie === 'function'
      ? (res.headers as any).getSetCookie()
      : []
  const parts: string[] = []
  let dC0: string | null = null
  for (const line of raw) {
    const kv = line.split(';')[0]
    parts.push(kv)
    const m = kv.match(/^d_c0=(.+)$/)
    if (m) dC0 = m[1]
  }
  return { cookie: parts.join('; '), d_c0: dC0 }
}

async function step(name: string, url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers, redirect: 'follow' })
  const body = await res.text()
  const brief = body.replace(/\s+/g, ' ').slice(0, 260)
  console.log(`\n===== ${name} =====`)
  console.log(`status: ${res.status}  content-type: ${res.headers.get('content-type') || '-'}`)
  if (typeof (res.headers as any).getSetCookie === 'function') {
    const sc = (res.headers as any).getSetCookie() as string[]
    if (sc.length) console.log(`set-cookie(${sc.length}): ${sc.map((s) => s.split('=')[0]).join(', ')}`)
  }
  console.log(`body[${body.length}]: ${brief}`)
  // JSON 结构速览
  try {
    const j = JSON.parse(body)
    if (Array.isArray(j.data)) {
      console.log(
        `json.data[${j.data.length}] 第一条 keys: ${j.data[0] ? Object.keys(j.data[0]).join(',') : '-'}`
      )
    } else {
      console.log(`json keys: ${Object.keys(j).slice(0, 12).join(',')}`)
    }
  } catch {
    /* HTML 或非 JSON */
  }
  return { res, body }
}

async function main() {
  // A. 首页：拿游客 cookie
  const home = await fetch('https://www.zhihu.com/', { headers: baseHeaders, redirect: 'follow' })
  const { cookie, d_c0 } = collectCookies(home)
  await home.text()
  console.log('===== A. 首页 =====')
  console.log(`status: ${home.status}`)
  console.log(`cookie 串: ${cookie || '(空)'}`)
  console.log(`d_c0: ${d_c0 ?? '(未下发)'}`)

  // B. search_v3 裸请求
  await step('B. search_v3 裸请求（无 cookie）', SEARCH_API, {
    ...baseHeaders,
    accept: 'application/json, text/plain, */*',
    referer: 'https://www.zhihu.com/search?q=' + QUERY
  })

  // C. search_v3 + 游客 cookie（demo 核心问题：免签名是否可行）
  await step('C. search_v3 + 游客 d_c0 cookie（无签名）', SEARCH_API, {
    ...baseHeaders,
    accept: 'application/json, text/plain, */*',
    referer: 'https://www.zhihu.com/search?q=' + QUERY,
    ...(cookie ? { cookie } : {})
  })

  // D. 搜索页 HTML
  await step('D. 搜索页 HTML /search', SEARCH_HTML, {
    ...baseHeaders,
    ...(cookie ? { cookie } : {})
  })

  console.log('\n===== 判读 =====')
  console.log('C 返回 200 且含 data 数组 → 免签名可行，zhihu-provider.ts 直接可用')
  console.log('C 返回 401/403 → 必须实现 x-zse-96 签名（或走 TikHub 代签 / 登录 cookie）')
  console.log('D 返回 200 且含结果卡 → 可走 HTML 解析模式（DDG 同款）')
}

main().catch((e) => {
  console.error('探测失败:', e)
  process.exit(1)
})
