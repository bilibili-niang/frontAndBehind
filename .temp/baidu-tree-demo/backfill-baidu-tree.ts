/**
 * 百度存量回填：全量 BAIDU share 行 → 文件树 + title + linkStatus
 *
 * 链路（baidu-tree-demo 已实测）：
 *   有码：GET init(BAIDUID) → POST verify(pwd) → BDCLND → GET /s/1xxx 拿 shareid/uk → /share/list 递归
 *   无码：直接 GET /s/1xxx，直出内容页则有 shareid 可列；跳 init 则跳过树
 *
 * 写入字段（逐条 UPDATE）：fileTree / title(白名单决策) / linkStatus / linkCheckReason / linkCheckedAt
 * 用法：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/baidu-tree-demo/backfill-baidu-tree.ts              # dry-run
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/baidu-tree-demo/backfill-baidu-tree.ts --apply      # 真写
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/baidu-tree-demo/backfill-baidu-tree.ts --apply --limit 5
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

import { decideShareTitle } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/panShareProber'
import type { FileTreeColumn } from '../../backend/apps/crossPlatformBackend/src/schema/share/Share'

const APPLY = process.argv.includes('--apply')
const LIMIT = (() => { const i = process.argv.indexOf('--limit'); return i > 0 ? Number(process.argv[i + 1]) : 9999 })()
const ROW_INTERVAL_MS = 1500   // 分享间隔离
const DIR_INTERVAL_MS = 400    // 目录递归间隔
const MAX_DEPTH = 4
const MAX_ENTRIES = 500
const MAX_PAGE_NUM = 100       // /share/list 每页条数

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const ts = () => new Date().toISOString().slice(11, 23)
const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// ---------- 百度探测（demo 链路封装）----------

interface FileTreeNode { name: string; type: 'dir' | 'file'; size?: number; children?: FileTreeNode[] }

interface BaiduProbe {
  status: 1 | 2 | 3          // valid / invalid / unknown
  reason: string
  realTitle: string | null   // list API title 末段（真资源名）
  tree: FileTreeNode | null
  entryCount: number
  totalSize: number
  truncated: boolean
}

/** 每个分享独立 cookie 会话 */
class Jar {
  private store = new Map<string, string>()
  collect(res: any) {
    for (const sc of (res.headers.getSetCookie?.() || [])) {
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) this.store.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
  }
  header() { return [...this.store.entries()].map(([k, v]) => `${k}=${v}`).join('; ') }
  get(n: string) { return this.store.get(n) }
}

async function jfetch(jar: Jar, url: string, opts: any = {}): Promise<any> {
  const cookie = jar.header()
  const res = await fetch(url, {
    ...opts,
    headers: {
      'user-agent': UA, 'accept-language': 'zh-CN,zh;q=0.9',
      ...(opts.referer ? { referer: opts.referer } : {}),
      ...(cookie ? { cookie } : {}),
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  })
  jar.collect(res)
  return res
}

function surlOf(url: string): string {
  const m = url.match(/pan\.baidu\.com\/s\/1?([A-Za-z0-9_-]+)/)
  if (!m) throw new Error(`surl 提取失败: ${url}`)
  return m[1]
}

/** 提取码清洗：库里实测有 markdown 残渣（如 "2036](https://pan.ba"），提取首个 4~8 位字母数字段 */
function cleanCode(raw: string | null): string | null {
  if (!raw) return null
  const m = raw.trim().match(/[a-zA-Z0-9]{4,8}/)
  return m ? m[0] : null
}

async function baiduProbe(url: string, rawCode: string | null): Promise<BaiduProbe> {
  const code = cleanCode(rawCode)
  const out: BaiduProbe = { status: 3, reason: '', realTitle: null, tree: null, entryCount: 0, totalSize: 0, truncated: false }
  const jar = new Jar()
  const surl = surlOf(url)
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`

  // 先摸一次分享页（无码直出内容页；有码 302 到 init）
  const r0 = await jfetch(jar, url, { redirect: 'follow', headers: { accept: 'text/html' } })
  const html0 = await r0.text()

  let html = html0
  if (/share\/init|输入提取码/.test(r0.url + html0.slice(0, 2000))) {
    // 需要提取码
    if (!code) { out.reason = '需提取码但库里无码，跳过树'; return out }
    // 正式走 init 页拿干净 BAIDUID，再 verify
    await jfetch(jar, initUrl, { headers: { accept: 'text/html' } }).then((r: any) => r.text())
    const rv = await jfetch(jar,
      `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`,
      { method: 'POST', referer: initUrl, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: `pwd=${code}&vcode=&vcode_str=` })
    const vb = await rv.json().catch(() => ({ errno: -999 }))
    if (vb.errno !== 0 || !jar.get('BDCLND')) {
      // -9 提取码错误（分享在，码不对，不误杀）；其余风控/异常
      out.status = vb.errno === -9 ? 3 : 3
      out.reason = vb.errno === -9 ? `提取码错误 errno=-9（分享存在，库内码不对）` : `verify 失败 errno=${vb.errno}`
      return out
    }
    await sleep(300)
    const r3 = await jfetch(jar, url, { redirect: 'follow', referer: initUrl, headers: { accept: 'text/html' } })
    html = await r3.text()
  }

  // 失效判定（内容页/init 页文案）
  if (/分享的文件已经被删除|分享已过期|你访问的页面不存在|分享不存在/.test(html)) {
    out.status = 2; out.reason = '页面宣告分享失效（删除/过期）'; return out
  }

  const shareid = html.match(/shareid:"([^"]+)"/)?.[1]
  const uk = html.match(/share_uk:"([^"]+)"/)?.[1]
  if (!shareid || !uk) {
    // 安全验证 / 未知形态
    if (/wappass|安全验证/.test(html)) { out.reason = '触发安全验证，放弃'; return out }
    out.reason = `内容页缺 shareid/uk（finalUrl=${r0.url.slice(0, 60)}）`; return out
  }

  // ---- /share/list 递归 ----
  let shareTitle: string | null = null
  let entries = 0

  async function listDir(dir: string): Promise<any[]> {
    const isRoot = dir === '/'
    const u = `https://pan.baidu.com/share/list?shareid=${shareid}&uk=${uk}&page=1&num=${MAX_PAGE_NUM}&dir=${encodeURIComponent(dir)}${isRoot ? '&root=1' : ''}`
    const res = await jfetch(jar, u, { referer: url, headers: { accept: 'application/json' } })
    const data = await res.json().catch(() => null)
    if (!data || data.errno !== 0 || !Array.isArray(data.list)) throw new Error(`listDir(${dir}) errno=${data?.errno ?? '非JSON'}`)
    if (data.title && !shareTitle) shareTitle = data.title
    return data.list
  }

  async function build(dir: string, depth: number): Promise<FileTreeNode[]> {
    if (depth > MAX_DEPTH) { out.truncated = true; return [] }
    const files = await listDir(dir)
    const nodes: FileTreeNode[] = []
    for (const f of files) {
      if (++entries > MAX_ENTRIES) { out.truncated = true; break }
      const name: string = f.server_filename || f.filename || '(未命名)'
      if (String(f.isdir) === '1') {
        nodes.push({ name, type: 'dir', children: await build(f.path, depth + 1) })
        await sleep(DIR_INTERVAL_MS)
      } else {
        nodes.push({ name, type: 'file', size: Number(f.size) || 0 })
      }
    }
    return nodes
  }

  const children = await build('/', 1).catch((e: any) => {
    // 根列表被拒（-21 处罚态等）：分享解锁了但列表不可见 → unknown 不误杀，不抛
    out.reason = `解锁成功但根列表失败：${e?.message || e}`
    return null
  })
  if (!children) return out
  out.status = 1
  out.reason = `解锁成功并取到列表（shareid=${shareid}）`
  out.realTitle = shareTitle?.split('/').filter(Boolean).pop() || null
  out.tree = { name: out.realTitle || `baidu-${surl.slice(0, 8)}`, type: 'dir', children }
  out.entryCount = entries
  const sum = (n: FileTreeNode): number => (n.type === 'file' ? n.size || 0 : (n.children || []).reduce((a, c) => a + sum(c), 0))
  out.totalSize = sum(out.tree)
  return out
}

// ---------- 主流程 ----------

interface Row { id: string; url: string; title: string; searchQuery: string | null; extractCode: string | null; linkStatus: number }

async function main() {
  log('INFO', `mode=${APPLY ? 'APPLY' : 'DRY-RUN'} limit=${LIMIT}`)
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })
  const [rows]: any[] = await conn.query(
    `SELECT id, url, title, searchQuery, extractCode, linkStatus FROM share
      WHERE platform='BAIDU' AND deletedAt IS NULL ORDER BY createdAt DESC LIMIT ?`, [LIMIT])
  log('INFO', `百度目标 ${rows.length} 行（有码 ${(rows as Row[]).filter(r => r.extractCode).length} / 无码 ${(rows as Row[]).filter(r => !r.extractCode).length}）`)

  const report: Record<string, number> = { total: rows.length, tree: 0, valid: 0, invalid: 0, unknown: 0, titleChanged: 0, written: 0, writeFailed: 0, errored: 0 }

  for (const [i, row] of (rows as Row[]).entries()) {
    const tag = `[${i + 1}/${rows.length}] ${row.id.slice(0, 8)}… 码=${row.extractCode || '无'}`
    try {
      let p = await baiduProbe(row.url, row.extractCode).catch(async (e: any) => {
        // 网络"terminated"类瞬断重试一次
        if (/terminated|fetch failed|ECONN/i.test(String(e?.message))) {
          log('WARN', `${tag} 网络瞬断，3s 后重试`)
          await sleep(3000)
          return baiduProbe(row.url, row.extractCode)
        }
        throw e
      })
      report[p.status === 1 ? 'valid' : p.status === 2 ? 'invalid' : 'unknown']++
      if (p.tree) report.tree++

      // title 决策：realTitle（list API 真名）> 无 → 保持
      const decision = decideShareTitle({
        searchQuery: row.searchQuery, realTitle: p.realTitle,
        treeRootNames: p.tree ? [p.tree.name, ...(p.tree.children || []).map(c => c.name)] : [],
        currentTitle: row.title,
      })
      const newTitle = decision.title || row.title
      const titleDiff = newTitle !== row.title
      if (titleDiff) report.titleChanged++

      const set: Record<string, any> = {
        linkStatus: p.status,
        linkCheckReason: `[title:${decision.source}] ${p.reason}`.slice(0, 255),
        linkCheckedAt: new Date(),
      }
      if (titleDiff) set.title = newTitle
      if (p.tree) {
        const ft: FileTreeColumn = {
          version: 1, tree: p.tree as any, fileCount: p.entryCount, totalSize: p.totalSize,
          probedAt: new Date().toISOString(), truncated: p.truncated,
        }
        set.fileTree = JSON.stringify(ft)
      }

      if (APPLY) {
        try {
          const keys = Object.keys(set).map(k => `\`${k}\` = ?`).join(', ')
          await conn.query(`UPDATE share SET ${keys} WHERE id = ?`, [...Object.values(set), row.id])
          report.written++
        } catch (e: any) { report.writeFailed++; log('ERROR', `${tag} 写库失败: ${e?.message}`) }
      }
      log('INFO', `${tag} ${p.status === 1 ? 'VALID' : p.status === 2 ? 'INVALID' : 'UNKNOWN'} tree=${p.tree ? `${p.entryCount}条/${(p.totalSize / 1024 ** 3).toFixed(1)}GB${p.truncated ? '(截断)' : ''}` : '-'}${titleDiff ? ` title→"${newTitle.slice(0, 40)}"` : ''} | ${p.reason}${APPLY ? '' : ' [dry]'}`)
    } catch (e: any) {
      report.errored++
      log('ERROR', `${tag} 异常: ${e?.message || e}`)
    }
    if (i < rows.length - 1) await sleep(ROW_INTERVAL_MS)
  }

  console.log(`\n========== 汇总 ==========`)
  console.table(report)
  await conn.end()
}

main().catch(e => { console.error('回填失败:', e?.message || e); process.exitCode = 1 })
