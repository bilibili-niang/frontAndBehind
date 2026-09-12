/**
 * 文件树实测（2026-09-12）
 *
 * node probe-test.js <mode>
 *   dump   — 打印库里疑似样本的完整树结构（对照用）
 *   probe  — 各平台随机抽活链资源，用当前 probeShare 重新实测文件树，
 *            输出深度/节点数/空目录/截断标记，与库内旧值对比
 *
 * 探测逻辑复用 app 内的 platformProbers（createRequire 引 app 依赖 + TS 源经 tsx 运行）。
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/file-tree-audit/probe-test.ts <mode>
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.join(__dirname, '../../backend/apps/crossPlatformBackend')
const require2 = createRequire(path.join(appDir, 'package.json'))
const mysql = require2('mysql2/promise')

const envText = fs.readFileSync(path.join(appDir, '.env'), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => l.includes('=') && !l.trim().startsWith('#')).map(l => {
    const i = l.indexOf('=')
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
  })
)

const mode = process.argv[2] || 'dump'

// 树形态统计（与 stats.js 同口径）
const calcDepth = (node) => {
  if (!node) return 0
  if (!node.children || !node.children.length) return 1
  return 1 + Math.max(...node.children.map(calcDepth))
}
const countNodes = (node) => {
  if (!node) return 0
  if (!node.children || !node.children.length) return 1
  return 1 + node.children.reduce((s, c) => s + countNodes(c), 0)
}
const countEmptyDirs = (node) => {
  if (!node) return 0
  if (node.type === 'dir' && (!node.children || node.children.length === 0)) return 1
  return (node.children || []).reduce((s, c) => s + countEmptyDirs(c), 0)
}
const describeTree = (node, indent = '', lines = [], maxLines = 14) => {
  if (!node || lines.length >= maxLines) return lines
  const flag = node.type === 'dir' && (!node.children || !node.children.length) ? '  ← 空目录' : ''
  lines.push(`${indent}${node.type === 'dir' ? '📁' : '📄'} ${node.name}${flag}`)
  if (node.children) node.children.slice(0, 6).forEach(c => describeTree(c, indent + '  ', lines, maxLines))
  if (node.children && node.children.length > 6) lines.push(`${indent}  … 共${node.children.length}项`)
  return lines
}

async function getConn() {
  return mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT),
    user: env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME
  })
}

if (mode === 'dump') {
  const conn = await getConn()
  // 典型样本：ALIYUN 单节点 / QUARK fc 与节点背离 / BAIDU 空目录（旧数据）
  const samples = [
    `platform='ALIYUN' AND linkStatus=1 ORDER BY RAND() LIMIT 2`,
    `platform='QUARK' AND title LIKE '%律师%' LIMIT 1`,
    `platform='BAIDU' AND title LIKE '%暗黑%' LIMIT 1`,
    `platform='BAIDU' AND linkStatus=1 ORDER BY RAND() LIMIT 2`,
    `platform='QUARK' AND linkStatus=1 ORDER BY RAND() LIMIT 2`
  ]
  for (const where of samples) {
    const [rows] = await conn.query(`SELECT id, platform, title, linkStatus, fileTree FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL AND ${where}`)
    for (const r of rows) {
      const ft = typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree
      console.log(`\n[${r.platform}] ${r.title} st=${r.linkStatus} id=${r.id}`)
      console.log(`  depth=${calcDepth(ft.tree)} nodes=${countNodes(ft.tree)} fc=${ft.fileCount} trunc=${ft.truncated} probedAt=${ft.probedAt}`)
      describeTree(ft.tree).forEach(l => console.log('  ' + l))
    }
  }
  await conn.end()
  process.exit(0)
}

// ---- probe 模式：随机抽样 + 当前代码实测 ----
const { probeShare } = await import(pathToFileURL(path.join(appDir, "src/service/Share/LinkCheck/platformProbers/index.ts")).href)
const { detectPlatform } = await import(pathToFileURL(path.join(appDir, "src/config/shareEnums.ts")).href)

const conn = await getConn()
// 各平台抽活链资源（linkStatus=1 且未软删），每平台 3 条；百度额外优先抽 09-03 旧数据行看新旧差异
const platforms = ['BAIDU', 'QUARK', 'ALIYUN']
const targets = []
for (const p of platforms) {
  const [rows] = await conn.query(
    `SELECT id, title, url, extractCode FROM share
     WHERE deletedAt IS NULL AND linkStatus=1 AND platform=? ORDER BY RAND() LIMIT 3`, [p])
  rows.forEach(r => targets.push(r))
}

console.log(`抽样 ${targets.length} 条，用当前 probeShare(fetchTree:true) 实测：\n`)
for (const t of targets) {
  try {
    const r = await probeShare(t.url, { extractCode: t.extractCode, fetchTree: true })
    const depth = calcDepth(r.tree)
    const nodes = countNodes(r.tree)
    const emptyDirs = countEmptyDirs(r.tree)
    console.log(`[${t.platform}] ${t.title.slice(0, 20)} | st=${r.linkStatus} depth=${depth} nodes=${nodes} fc=${r.fileCount} trunc=${r.truncated} 空目录=${emptyDirs} 耗时=${r.elapsedMs}ms`)
    if (emptyDirs > 0 || depth <= 1) {
      describeTree(r.tree).forEach(l => console.log('    ' + l))
    }
  } catch (e) {
    console.log(`[${t.platform}] ${t.title.slice(0, 20)} | 探测异常: ${e.message.slice(0, 100)}`)
  }
  await new Promise(r2 => setTimeout(r2, 1200)) // 防风控间隔
}
await conn.end()

// ==== diag 模式：定向诊断阿里/百度异常样本（不进主流程，单独跑 node probe-test.mts diag） ====
if (process.argv[2] === 'diag') {
  const { requestWithTimeout } = await import(pathToFileURL(path.join(appDir, 'src/utils/httpFetch.ts')).href)
  const conn2 = await getConn()

  // 阿里 3 条样本：hasPwd / extractCode / root 列表原始 items
  const [aliRows] = await conn2.query(
    `SELECT id, title, url, extractCode FROM share WHERE deletedAt IS NULL AND platform='ALIYUN' AND linkStatus=1 ORDER BY RAND() LIMIT 4`)
  console.log('===== 阿里诊断 =====')
  for (const t of aliRows) {
    try {
      const shareId = decodeURIComponent(t.url).match(/\/s\/([a-zA-Z0-9]+)/)?.[1]
      const headers = {
        'content-type': 'application/json',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        origin: 'https://www.alipan.com',
        referer: 'https://www.alipan.com/',
        'x-canary': 'client=web,app=share,version=v2.3.1',
      }
      const info = await (await requestWithTimeout('https://api.alipan.com/adrive/v2/share_link/get_share_by_anonymous', { method: 'POST', headers, body: JSON.stringify({ share_id: shareId }) }, 8000)).json()
      const hasPwd = info?.has_pwd
      const fc = info?.file_count
      // 有 token 才列 root
      let rootItems = -1, firstItem = null
      const token = await (await requestWithTimeout('https://api.alipan.com/v2/share_link/get_share_token', { method: 'POST', headers, body: JSON.stringify({ share_id: shareId, ...(t.extractCode ? { share_pwd: t.extractCode } : {}) }) }, 8000)).json()
      if (token?.share_token) {
        await new Promise(r => setTimeout(r, 500))
        const list = await (await requestWithTimeout('https://api.alipan.com/adrive/v3/file/list', { method: 'POST', headers: { ...headers, 'x-share-token': token.share_token }, body: JSON.stringify({ share_id: shareId, parent_file_id: 'root', limit: 50, marker: '', order_by: 'name', order_direction: 'ASC' }) }, 8000)).json()
        rootItems = list?.items?.length ?? -1
        firstItem = list?.items?.[0] ? { name: list.items[0].name, type: list.items[0].type } : (list?.code ? `code=${list.code}` : '空 items')
      }
      console.log(`[${t.title.slice(0,16)}] extractCode=${JSON.stringify(t.extractCode)} hasPwd=${hasPwd} fc=${fc} rootItems=${rootItems} first=${JSON.stringify(firstItem)}`)
      await new Promise(r => setTimeout(r, 1000))
    } catch (e) { console.log(`[${t.title.slice(0,16)}] 诊断异常: ${e.message.slice(0,80)}`) }
  }

  // 百度：随机活链 3 条，打印 probeShare 完整 reason
  console.log('\n===== 百度诊断（reason 明细） =====')
  const [baiduRows] = await conn2.query(
    `SELECT id, title, url, extractCode FROM share WHERE deletedAt IS NULL AND platform='BAIDU' AND linkStatus=1 ORDER BY RAND() LIMIT 3`)
  for (const t of baiduRows) {
    const r = await probeShare(t.url, { extractCode: t.extractCode, fetchTree: true })
    const d = calcDepth(r.tree)
    console.log(`[${t.title.slice(0,16)}] code=${JSON.stringify(t.extractCode)} st=${r.linkStatus} depth=${d} nodes=${countNodes(r.tree)} trunc=${r.truncated}`)
    console.log(`   reason: ${r.reason}`)
    await new Promise(r2 => setTimeout(r2, 1500))
  }
  await conn2.end()
  process.exit(0)
}
