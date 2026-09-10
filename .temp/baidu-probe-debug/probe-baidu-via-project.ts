/**
 * 百度资源树探测抽样：调用项目真实爬取逻辑（platformProbers.probeShare）
 *
 * 原则：
 * - 复用 PanCrawlService.persistResource 同一份 probeShare 代码（非复制品）
 * - 只读：SELECT share 表随机抽百度有效链接；不 UPDATE/INSERT 任何业务表
 * - 输出全部落 JSON：.temp/baidu-probe-via-project-result.json
 *
 * 用法（与 backfill-baidu-tree.ts 同姿势，tsconfig paths 解析 @/ 别名）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/probe-baidu-via-project.ts            # 默认 10 条
 *   npx tsx --tsconfig tsconfig.json ../../../.temp/probe-baidu-via-project.ts 5         # 抽 5 条
 */
import path from 'node:path'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

// 项目真实探测入口（PanCrawlService.persistResource:510 调用的同一函数）
import { probeShare } from '../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/index'

const SAMPLE_SIZE = Number(process.argv[2]) || 10
const ROW_INTERVAL_MS = 1500
const OUT_FILE = path.resolve(__dirname, 'baidu-probe-via-project-result.json')

const ts = () => new Date().toISOString().slice(11, 23)
const log = (lvl: string, msg: string) => console.log(`[${ts()}] [${lvl}] ${msg}`)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

interface FileTreeNode { name: string; type: 'dir' | 'file'; size?: number; children?: FileTreeNode[] }
function treeDepth(n: FileTreeNode | null | undefined): number {
  if (!n) return 0
  if (!n.children?.length) return 1
  return 1 + Math.max(...n.children.map(treeDepth))
}
function countNodes(n: FileTreeNode | null | undefined): number {
  if (!n) return 0
  return 1 + (n.children || []).reduce((a, c) => a + countNodes(c), 0)
}
/** 树形预览（每层最多展示 6 项） */
function renderTree(n: FileTreeNode, indent = '', isLast = true): string[] {
  const line = `${indent}${isLast ? '└─ ' : '├─ '}${n.type === 'dir' ? '[D]' : '[F]'} ${n.name}${n.type === 'file' && n.size ? ` (${(n.size / 1024 / 1024).toFixed(1)}MB)` : ''}`
  const lines = [line]
  if (n.children?.length) {
    const shown = n.children.slice(0, 6)
    shown.forEach((c, i) => lines.push(...renderTree(c, indent + (isLast ? '   ' : '│  '), i === shown.length - 1)))
    if (n.children.length > shown.length) lines.push(`${indent}   … 还有 ${n.children.length - shown.length} 项`)
  } else if (n.type === 'dir') {
    lines.push(`${indent}   （未展开/无 children —— 现行实现只抓顶层）`)
  }
  return lines
}

async function main() {
  log('INFO', `样本量=${SAMPLE_SIZE}（share 表 BAIDU / linkStatus=1 随机）`)
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME,
  })
  const [rows]: any[] = await conn.query(
    `SELECT id, title, url, extractCode FROM share
      WHERE platform='BAIDU' AND deletedAt IS NULL AND linkStatus=1
      ORDER BY RAND() LIMIT ?`, [SAMPLE_SIZE])
  await conn.end()
  log('INFO', `抽中 ${rows.length} 条`)

  const results: any[] = []
  for (const [i, row] of rows.entries()) {
    const extractCode = row.extractCode ? String(row.extractCode).trim().match(/[a-zA-Z0-9]{4,8}/)?.[0] ?? null : null
    log('INFO', `[${i + 1}/${rows.length}] ${row.id.slice(0, 8)} "${String(row.title).slice(0, 24)}" 码=${extractCode ?? '无'} 开始探测…`)
    let item: any
    try {
      // 与 PanCrawlService.persistResource:510 同参数形态（fetchTree:true，其余走默认预算）
      const probed = await probeShare(row.url, { extractCode, fetchTree: true })
      item = {
        id: row.id,
        dbTitle: row.title,
        url: row.url,
        extractCode,
        linkStatus: probed.linkStatus,
        reason: probed.reason,
        probedTitle: probed.title,
        fileCount: probed.fileCount,
        totalSize: probed.totalSize,
        truncated: probed.truncated,
        elapsedMs: probed.elapsedMs,
        treeDepth: treeDepth(probed.tree),
        treeNodeCount: countNodes(probed.tree),
        tree: probed.tree,
      }
      log(probed.tree ? 'OK' : 'WARN',
        `status=${probed.linkStatus} 标题=${probed.title ?? '-'} 树深=${item.treeDepth} 节点=${item.treeNodeCount} fileCount=${probed.fileCount ?? '-'} truncated=${probed.truncated} ${probed.elapsedMs}ms`)
      if (probed.tree) console.log(renderTree(probed.tree).map(l => '    ' + l).join('\n'))
    } catch (e: any) {
      item = { id: row.id, dbTitle: row.title, url: row.url, extractCode, error: e?.message || String(e) }
      log('ERROR', `探测异常: ${e?.message || e}`)
    }
    results.push(item)
    if (i < rows.length - 1) await sleep(ROW_INTERVAL_MS)
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    codePath: 'backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/index.ts (probeShare -> baiduProbe)',
    sampleRule: `share 表 platform=BAIDU linkStatus=1 随机 ${SAMPLE_SIZE} 条，只读探测，未写库`,
    total: results.length,
    gotTree: results.filter(r => r.tree).length,
    results,
  }
  writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2), 'utf8')
  log('INFO', `汇总：${summary.gotTree}/${summary.total} 条取到树，已写 ${OUT_FILE}`)
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
