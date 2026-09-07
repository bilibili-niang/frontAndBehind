/**
 * 迅雷 (XUNLEI) 资源树探测 — 实测脚本
 *
 * 目的：验证当前 backend 的探针逻辑（platformProbers/index.ts → htmlFallback.ts）
 *       对 XUNLEI 平台能否拿到 fileTree；并试探其它可行的探测路径。
 *
 * 不修改任何源码、只读 DB、不落库（除非显式 --write-back）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   npx tsx ../../.temp/xunlei-probe-test.mts                # 探测 DB 最近 3 条 XUNLEI
 *   npx tsx ../../.temp/xunlei-probe-test.mts --id <id>     # 探测指定 share.id
 *   npx tsx ../../.temp/xunlei-probe-test.mts --url <url>   # 探测任意 URL（必须 pan.xunlei.com）
 */

import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
const TIMEOUT_MS = 10_000

const backendRequire = createRequire(
  path.resolve(__dirname, '..', 'backend', 'package.json')
)

interface ShareRow {
  id: string
  title: string
  url: string
  extractCode: string | null
  linkStatus: number
  linkCheckReason: string | null
  fileTree: unknown
}

// ---------- DB ----------

async function loadXunleiShares(limit: number): Promise<ShareRow[]> {
  const dotenv = backendRequire('dotenv')
  dotenv.config({
    path: path.resolve(
      __dirname, '..', 'backend', 'apps', 'crossPlatformBackend', '.env'
    )
  })
  const { Sequelize } = backendRequire('sequelize')
  const seq = new Sequelize(
    process.env.DATABASE_NAME,
    process.env.USER_NAME,
    process.env.DATABASE_PASSWORD,
    {
      dialect: 'mysql',
      host: process.env.DATABASE_HOST || '127.0.0.1',
      port: Number(process.env.DATABASE_PORT) || 3306,
      logging: false,
    }
  )
  try {
    const [rows]: any[] = await seq.query(
      `SELECT id, title, url, extractCode, linkStatus, linkCheckReason, fileTree
       FROM share
       WHERE platform = 'XUNLEI' AND deletedAt IS NULL
       ORDER BY createdAt DESC LIMIT ?`,
      { replacements: [limit] }
    )
    return rows
  } finally {
    await seq.close()
  }
}

async function loadShareById(id: string): Promise<ShareRow | null> {
  const dotenv = backendRequire('dotenv')
  dotenv.config({
    path: path.resolve(
      __dirname, '..', 'backend', 'apps', 'crossPlatformBackend', '.env'
    )
  })
  const { Sequelize } = backendRequire('sequelize')
  const seq = new Sequelize(
    process.env.DATABASE_NAME,
    process.env.USER_NAME,
    process.env.DATABASE_PASSWORD,
    {
      dialect: 'mysql',
      host: process.env.DATABASE_HOST || '127.0.0.1',
      port: Number(process.env.DATABASE_PORT) || 3306,
      logging: false,
    }
  )
  try {
    const [rows]: any[] = await seq.query(
      `SELECT id, title, url, extractCode, linkStatus, linkCheckReason, fileTree
       FROM share WHERE id = ? AND deletedAt IS NULL LIMIT 1`,
      { replacements: [id] }
    )
    return rows[0] || null
  } finally {
    await seq.close()
  }
}

// ---------- HTTP ----------

async function fetchRaw(url: string, init: RequestInit = {}): Promise<{ status: number; finalUrl: string; body: string; headers: Record<string, string> }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, {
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
    const body = await res.text()
    const headers: Record<string, string> = {}
    res.headers.forEach((v, k) => { headers[k] = v })
    return { status: res.status, finalUrl: res.url, body, headers }
  } finally {
    clearTimeout(timer)
  }
}

// ---------- 探测步骤 ----------

interface StepResult {
  step: string
  status: number | null
  finalUrl: string | null
  bodyBytes: number
  title: string | null
  /** 关键信号：json / file 列表 / captcha / 错误码 */
  signals: string[]
  snippet: string
}

function step(name: string, status: number | null, finalUrl: string | null, body: string, signals: string[], extraTitle: string | null = null): StepResult {
  const titleMatch = body.match(/<title[^>]*>([^<]{1,200})<\/title>/i)
  const title = extraTitle || (titleMatch ? titleMatch[1].trim() : null)
  const first200 = body.slice(0, 200).replace(/\s+/g, ' ').trim()
  // 显式赋值：shorthand `step` 会指向函数自身（被 JSON.stringify 丢）
  return {
    step: name, status, finalUrl, bodyBytes: body.length, title, signals, snippet: first200,
  }
}

async function probeSharePage(url: string): Promise<StepResult> {
  try {
    const r = await fetchRaw(url, {
      headers: { accept: 'text/html,application/xhtml+xml' },
    })
    const signals: string[] = []
    if (r.body.includes('分享已取消')) signals.push('文案:分享已取消')
    if (r.body.includes('分享不存在')) signals.push('文案:分享不存在')
    if (r.body.includes('链接已失效')) signals.push('文案:链接已失效')
    if (r.body.includes('分享已过期')) signals.push('文案:分享已过期')
    if (r.body.includes('安全验证') || r.body.includes('滑块') || r.body.includes('captcha')) signals.push('风控/验证')
    if (r.body.includes('_nuxt') || r.body.includes('__NUXT__')) signals.push('Nuxt SSR 骨架')
    if (r.body.includes('window.__INITIAL_STATE__')) signals.push('INITIAL_STATE 注入')
    if (/\\\"files\\\"|\\\"file_id\\\"|\\\"share_id\\\"/.test(r.body)) signals.push('含文件数据 JSON')
    return step('A.分享页 HTML', r.status, r.finalUrl, r.body, signals)
  } catch (err: any) {
    return step('A.分享页 HTML', null, null, err.message || String(err), ['NETWORK_ERROR'])
  }
}

/** 探测 B：浏览器访问分享页时，Nuxt hydration 后的客户端数据接口 */
async function probeClientApi(shareId: string): Promise<StepResult> {
  const endpoints = [
    // 迅雷公开 web 端接口（无鉴权）
    `https://api-pan.xunlei.com/drive/v1/share?share_id=${shareId}`,
    `https://api-pan.xunlei.com/drive/v1/share/detail?share_id=${shareId}`,
    `https://pan.xunlei.com/api/drive/v1/share?share_id=${shareId}`,
    // 一些第三方文档里见过的端点
    `https://api-shoulei.xunlei.com/drive/v1/share?share_id=${shareId}`,
  ]
  const allSignals: string[] = []
  let lastBody = ''
  let lastStatus: number | null = null
  let lastUrl: string | null = null
  for (const ep of endpoints) {
    try {
      const r = await fetchRaw(ep, {
        headers: {
          accept: 'application/json, text/plain',
          referer: 'https://pan.xunlei.com/',
          origin: 'https://pan.xunlei.com',
          'x-device-id': 'test-device-id',
        },
      })
      lastBody = r.body
      lastStatus = r.status
      lastUrl = r.finalUrl
      try {
        const j = JSON.parse(r.body)
        allSignals.push(`${ep.split('?')[0].split('/').slice(-2).join('/')}:${r.status} ${j?.code ?? j?.error_code ?? '?'}`)
      } catch {
        allSignals.push(`${ep.split('?')[0].split('/').slice(-2).join('/')}:${r.status} non-json(${r.body.length}b)`)
      }
    } catch (err: any) {
      allSignals.push(`${ep.split('?')[0].split('/').slice(-2).join('/')}:NET_ERR(${err.message?.slice(0, 30)})`)
    }
  }
  return step('B.客户端 API (无 sign)', lastStatus, lastUrl, lastBody, allSignals)
}

/** 探测 C：试 x-device-sign / captcha-credentials 头部（伪造空签名） */
async function probeWithDeviceSign(shareId: string): Promise<StepResult> {
  const signals: string[] = []
  let lastBody = ''
  let lastStatus: number | null = null
  let lastUrl: string | null = null
  try {
    const r = await fetchRaw(
      `https://api-pan.xunlei.com/drive/v1/share?share_id=${shareId}`,
      {
        headers: {
          accept: 'application/json',
          referer: 'https://pan.xunlei.com/',
          origin: 'https://pan.xunlei.com',
          'x-device-id': 'a1b2c3d4e5f6',
          'x-device-sign': 'fake-sign',
          'x-client-version': '7.2.0.310',
          'x-platform-version': '14',
          'x-application-name': 'xunlei-pan-web',
        },
      }
    )
    lastBody = r.body
    lastStatus = r.status
    lastUrl = r.finalUrl
    try {
      const j = JSON.parse(r.body)
      signals.push(`code=${j?.code ?? '?'} msg=${j?.message ?? j?.error_description ?? '?'}`)
      if (j?.data?.share_id) signals.push('有 share_id 字段（疑似成功）')
      if (j?.data?.files || j?.data?.file_list) signals.push('含 files/file_list')
    } catch {
      signals.push(`non-json ${r.body.length}b`)
    }
  } catch (err: any) {
    signals.push('NET_ERR ' + (err.message?.slice(0, 30) || ''))
  }
  return step('C.API + fake device sign', lastStatus, lastUrl, lastBody, signals)
}

/** 探测 D：移动端 UA 试分享页（移动端 SSR 可能不同） */
async function probeMobileUA(url: string): Promise<StepResult> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': MOBILE_UA,
        'accept-language': 'zh-CN,zh;q=0.9',
        'accept-encoding': 'identity',
      },
    })
    clearTimeout(timer)
    const body = await res.text()
    const signals: string[] = []
    const titleMatch = body.match(/<title[^>]*>([^<]{1,200})<\/title>/i)
    if (body.includes('分享已取消')) signals.push('文案:分享已取消')
    if (body.includes('安全验证')) signals.push('风控')
    if (titleMatch) signals.push(`title="${titleMatch[1].trim()}"`)
    return step('D.移动端 UA 分享页', res.status, res.url, body, signals, titleMatch ? titleMatch[1].trim() : null)
  } catch (err: any) {
    return step('D.移动端 UA 分享页', null, null, err.message || String(err), ['NETWORK_ERROR'])
  }
}

/** 探测 E：当前项目逻辑能拿到的 linkStatus / fileTree（对照 DB 已存值） */
function compareWithStored(row: ShareRow): string[] {
  const out: string[] = []
  out.push(`DB.title="${row.title.slice(0, 50)}"`)
  out.push(`DB.linkStatus=${row.linkStatus} (0=未检/1=有效/2=失效/3=异常)`)
  if (row.linkCheckReason) out.push(`DB.reason="${row.linkCheckReason.slice(0, 80)}"`)
  if (row.fileTree) {
    const ft = row.fileTree as any
    out.push(`DB.fileTree: fileCount=${ft.fileCount ?? '?'} totalSize=${ft.totalSize ?? '?'} truncated=${ft?.truncated} version=${ft?.version}`)
    if (ft.tree) out.push(`DB.fileTree.tree.name="${ft.tree.name}"`)
  } else {
    out.push('DB.fileTree=null（未探测到）')
  }
  return out
}

// ---------- 单链接探测 ----------

interface ProbeReport {
  shareId: string
  url: string
  extractCode: string | null
  steps: StepResult[]
  dbCompare: string[]
  /** 总结：当前逻辑能否拿到 fileTree */
  verdict: {
      canGetFileTree: boolean
      canGetTitle: boolean
      canGetLinkStatus: 'valid' | 'invalid' | 'unknown'
      reason: string
    }
}

function summarize(steps: StepResult[], dbRow: ShareRow): ProbeReport['verdict'] {
  // 过滤掉非 StepResult（防御性）
  const safe = steps.filter((s): s is StepResult => !!s && typeof s.step === 'string')
  const htmlStep = safe.find(s => s.step.startsWith('A.'))
  const apiStep = safe.find(s => s.step.startsWith('B.') || s.step.startsWith('C.'))

  // 有效信号：API 步骤返回 code=0 或含 files
  const apiHasFiles = apiStep?.signals.some(s => /含 files|file_list|share_id/.test(s))
  // 失效信号：HTML 含取消/不存在/失效文案
  const htmlInvalid = htmlStep?.signals.some(s => /分享已取消|分享不存在|链接已失效|分享已过期/.test(s))
  // 标题信号：HTML title 不是"迅雷"骨架
  const htmlHasRealTitle = htmlStep?.title && htmlStep.title !== '迅雷' && htmlStep.title.length > 2

  let canGetFileTree = false
  let canGetTitle = false
  let canGetLinkStatus: 'valid' | 'invalid' | 'unknown' = 'unknown'
  let reason = ''

  if (apiHasFiles) {
    canGetFileTree = true
    canGetLinkStatus = 'valid'
    reason = 'API 端点返回文件数据'
  } else if (htmlInvalid) {
    canGetLinkStatus = 'invalid'
    reason = 'HTML 命中失效文案'
  } else if (htmlHasRealTitle) {
    canGetTitle = true
    // 有真实 title 但无文件列表 → 推测有效但拿不到树
    canGetLinkStatus = 'valid'
    canGetFileTree = false
    reason = `HTML 含真实 title「${htmlStep?.title}」但无文件数据`
  } else {
    reason = `HTML 零信号（Nuxt SSR 骨架，title="${htmlStep?.title}"），API 拒绝/无 sign`
  }

  return { canGetFileTree, canGetTitle, canGetLinkStatus, reason }
}

async function probeOne(row: ShareRow): Promise<ProbeReport> {
  const url = row.url
  const shareIdMatch = url.match(/\/s\/([a-zA-Z0-9_-]+)/)
  const shareId = shareIdMatch ? shareIdMatch[1] : 'unknown'

  console.log(`\n${'='.repeat(72)}\n[${row.id}] ${url}  (code=${row.extractCode ?? '无'})`)
  const [a, b, c, d] = await Promise.all([
    probeSharePage(url),
    probeClientApi(shareId),
    probeWithDeviceSign(shareId),
    probeMobileUA(url),
  ])
  const steps = [a, b, c, d]
  const dbCompare = compareWithStored(row)
  const verdict = summarize(steps, row)

  for (const s of steps) {
    if (!s || typeof s.step !== 'string') {
      console.log(`\n  [skip malformed step] ${JSON.stringify(s)?.slice(0, 200)}`)
      continue
    }
    console.log(`\n  ${s.step}`)
    console.log(`    status=${s.status} finalUrl=${s.finalUrl?.slice(0, 60) ?? '-'} bytes=${s.bodyBytes}`)
    if (s.title) console.log(`    title="${s.title}"`)
    if (s.signals?.length) console.log(`    signals: ${s.signals.join(' | ')}`)
    console.log(`    snippet: ${(s.snippet || '').slice(0, 140)}${(s.snippet || '').length > 140 ? '…' : ''}`)
  }
  console.log(`\n  DB 现状:`)
  for (const line of dbCompare) console.log(`    - ${line}`)

  console.log(`\n  ★ 结论: ${verdict.canGetLinkStatus.toUpperCase()} | fileTree=${verdict.canGetFileTree ? 'YES' : 'NO'} | title=${verdict.canGetTitle ? 'YES' : 'NO'}`)
  console.log(`    ${verdict.reason}`)

  return { shareId: row.id, url, extractCode: row.extractCode, steps, dbCompare, verdict }
}

// ---------- CLI ----------

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const idIdx = args.indexOf('--id')
  const urlIdx = args.indexOf('--url')

  let rows: ShareRow[] = []
  if (idIdx >= 0) {
    const id = args[idIdx + 1]
    const row = await loadShareById(id)
    if (!row) {
      console.log(`[DB] 未找到 id=${id}`)
      return
    }
    rows = [row]
  } else if (urlIdx >= 0) {
    const url = args[urlIdx + 1]
    if (!/pan\.xunlei\.com/.test(url)) {
      console.log('URL 必须含 pan.xunlei.com')
      return
    }
    rows = [{ id: 'cli', title: '(命令行)', url, extractCode: null, linkStatus: -1, linkCheckReason: null, fileTree: null }]
  } else {
    rows = await loadXunleiShares(3)
    if (rows.length === 0) {
      console.log('[DB] share 表无 XUNLEI 平台记录')
      return
    }
  }

  const reports: ProbeReport[] = []
  for (const row of rows) {
    try {
      const r = await probeOne(row)
      reports.push(r)
    } catch (err: any) {
      console.error(`[ERR] ${row.url}: ${err.message || err}`)
    }
    // 礼貌间隔
    await new Promise(r => setTimeout(r, 1200))
  }

  console.log(`\n${'#'.repeat(72)}\n汇总（${reports.length} 条）`)
  for (const r of reports) {
    const v = r.verdict
    const mark = v.canGetLinkStatus === 'valid' ? '✓' : v.canGetLinkStatus === 'invalid' ? '✗' : '?'
    console.log(`  ${mark} [${r.shareId.slice(0, 8)}] ${v.canGetLinkStatus.toUpperCase().padEnd(7)} tree=${v.canGetFileTree ? 'Y' : 'N'} title=${v.canGetTitle ? 'Y' : 'N'}  ${r.url.slice(0, 70)}`)
  }
  const canGetTree = reports.filter(r => r.verdict.canGetFileTree).length
  const canGetValid = reports.filter(r => r.verdict.canGetLinkStatus === 'valid').length
  console.log(`\n  → fileTree 可获取: ${canGetTree}/${reports.length}`)
  console.log(`  → linkStatus=valid 可判定: ${canGetValid}/${reports.length}`)
}

main().catch(err => {
  console.error('脚本执行失败:', err?.message || err)
  process.exitCode = 1
})