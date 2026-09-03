/**
 * Step 3：完整链路 demo —— unlock → 递归 /share/list → FileTreeNode 树
 *
 * 产出与项目 share.fileTree 同构：{ name, type:'dir'|'file', size?, children? }
 * 约束（与项目 probeShare 对齐）：maxDepth 4 / maxEntries 500 / 请求间隔 400ms
 *
 * 用法：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/baidu-tree-demo/step3-tree.ts                          # 金样本
 *   npx tsx ../../../.temp/baidu-tree-demo/step3-tree.ts <url> <码>               # 任意样本
 */
import { writeFileSync } from 'node:fs'
import { CookieJar, jarFetch, extractSurl, log, sleep, GOLDEN } from './lib'

interface FileTreeNode { name: string; type: 'dir' | 'file'; size?: number; children?: FileTreeNode[] }

const MAX_DEPTH = 4
const MAX_ENTRIES = 500
const INTERVAL_MS = 400

async function main() {
  const [urlArg, codeArg] = process.argv.slice(2)
  const url = urlArg || GOLDEN.url
  const code = codeArg || GOLDEN.code

  const jar = new CookieJar()
  const surl = extractSurl(url)
  log('INFO', `样本 ${url}  码=${code}`)

  // ---- unlock（step1 已验证链路）----
  const initUrl = `https://pan.baidu.com/share/init?surl=${surl}`
  await jarFetch(initUrl, { jar }).then(r => r.text())
  const r2 = await jarFetch(
    `https://pan.baidu.com/share/verify?surl=${surl}&t=${Date.now()}&channel=chunlei&web=1&app_id=250528&web=1&clienttype=0`,
    { jar, method: 'POST', referer: initUrl, headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: `pwd=${code}&vcode=&vcode_str=` })
  const vb = await r2.json().catch(() => ({ errno: -1 }))
  if (vb.errno !== 0) throw new Error(`verify 失败 errno=${vb.errno}（码错/风控/需验证码）`)
  log('INFO', `verify ✓ BDCLND=${jar.get('BDCLND')?.slice(0, 20)}…`)

  const r3 = await jarFetch(url, { jar, referer: initUrl })
  const html = await r3.text()
  const shareid = html.match(/shareid:"([^"]+)"/)?.[1]
  const uk = html.match(/share_uk:"([^"]+)"/)?.[1]
  if (!shareid || !uk) throw new Error('yunData 缺 shareid/share_uk')
  log('INFO', `shareid=${shareid}  share_uk=${uk}`)

  // ---- 列目录（step2 已验证接口）----
  let entryCount = 0
  let truncated = false
  let shareTitle: string | null = null

  async function listDir(dir: string): Promise<any[]> {
    const isRoot = dir === '/'
    const u =
      `https://pan.baidu.com/share/list?shareid=${shareid}&uk=${uk}` +
      `&page=1&num=100&dir=${encodeURIComponent(dir)}${isRoot ? '&root=1' : ''}`
    const res = await jarFetch(u, { jar, referer: url, headers: { accept: 'application/json' } })
    const data = await res.json().catch(() => null)
    if (!data || data.errno !== 0 || !Array.isArray(data.list)) {
      throw new Error(`listDir(${dir}) errno=${data?.errno ?? '非JSON'}`)
    }
    if (data.title && !shareTitle) shareTitle = data.title
    return data.list
  }

  async function buildTree(dir: string, depth: number): Promise<FileTreeNode[]> {
    if (depth > MAX_DEPTH) { truncated = true; return [] }
    const files = await listDir(dir)
    const nodes: FileTreeNode[] = []
    for (const f of files) {
      if (++entryCount > MAX_ENTRIES) { truncated = true; break }
      const name: string = f.server_filename || f.filename || '(未命名)'
      if (String(f.isdir) === '1') {
        const children = await buildTree(f.path, depth + 1)
        nodes.push({ name, type: 'dir', children })
        await sleep(INTERVAL_MS)
      } else {
        nodes.push({ name, type: 'file', size: Number(f.size) || 0 })
      }
    }
    return nodes
  }

  const t0 = Date.now()
  const children = await buildTree('/', 1)
  // 根只包一层：金样本根下就一个文件夹，根节点用分享名
  const rootName = shareTitle?.split('/').pop() || `baidu-share-${surl.slice(0, 8)}`
  const tree: FileTreeNode = { name: rootName, type: 'dir', children }
  log('INFO', `树完成 ${((Date.now() - t0) / 1000).toFixed(1)}s  条目=${entryCount}  truncated=${truncated}  title=${JSON.stringify(shareTitle)}`)

  // 树形打印（目录全展开，文件只列前 5 个/层）
  function render(n: FileTreeNode, indent = '', isLast = true): string[] {
    const line = `${indent}${isLast ? '└─ ' : '├─ '}${n.type === 'dir' ? '📁' : '📄'} ${n.name}${n.type === 'file' && n.size ? ` (${(n.size / 1024 / 1024 / 1024).toFixed(2)}GB)` : ''}`
    const lines = [line]
    if (n.children?.length) {
      const shown = n.children.slice(0, 8)
      shown.forEach((c, i) => lines.push(...render(c, indent + (isLast ? '   ' : '│  '), i === shown.length - 1)))
      if (n.children.length > shown.length) lines.push(`${indent}   … 还有 ${n.children.length - shown.length} 项`)
    }
    return lines
  }
  console.log('\n' + render(tree).join('\n'))

  // 存盘（与项目 FileTreeColumn 同构）
  const out = {
    version: 1, tree,
    fileCount: entryCount,
    totalSize: (function sum(n: FileTreeNode): number {
      return n.type === 'file' ? (n.size || 0) : (n.children || []).reduce((a, c) => a + sum(c), 0)
    })(tree),
    probedAt: new Date().toISOString(), truncated,
  }
  const file = `${__dirname}/step3-tree-output.json`
  writeFileSync(file, JSON.stringify(out, null, 2), 'utf8')
  log('INFO', `已存 ${file}  totalSize=${(out.totalSize / 1024 / 1024 / 1024).toFixed(2)}GB`)
}

main().catch(e => { console.error('step3 失败:', e?.message || e); process.exitCode = 1 })
