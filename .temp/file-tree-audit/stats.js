/**
 * 文件树数据审计（2026-09-12）
 *
 * 用途：统计远程库 share 表各平台 fileTree 数据特征，定位「只爬一层」疑似样本。
 * 判定指标（JS 侧算，不依赖 MySQL JSON 递归）：
 *   - treeDepth：树实际最大深度（根=0）
 *   - actualNodes：树实际节点总数
 *   - fileCount：平台直出的文件+目录总数（树截断时以此为准）
 *   - fileCount 与 actualNodes 严重背离（fileCount > actualNodes）= 疑似未递归/截断
 *
 * 跑法：node stats.js（直连 .env 的 DATABASE_*）
 */
const { createRequire } = require('node:module')
const fs = require('node:fs')
const path = require('node:path')

const require2 = createRequire(path.join(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))
const mysql = require2('mysql2/promise')

// 读 .env（不打印敏感值）
const envText = fs.readFileSync(path.join(__dirname, '../../backend/apps/crossPlatformBackend/.env'), 'utf8')
const env = Object.fromEntries(
  envText.split(/\r?\n/).filter(l => l.includes('=') && !l.trim().startsWith('#')).map(l => {
    const i = l.indexOf('=')
    return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
  })
)

;(async () => {
  const conn = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT),
    user: env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME
  })

  // 1. 平台分布
  const [platforms] = await conn.query(
    `SELECT platform, COUNT(*) AS total,
       SUM(fileTree IS NOT NULL) AS withTree,
       SUM(linkStatus=1) AS valid, SUM(linkStatus=2) AS invalid, SUM(linkStatus=3) AS err
     FROM share WHERE deletedAt IS NULL GROUP BY platform ORDER BY total DESC`
  )
  console.log('===== 平台分布 =====')
  console.table(platforms)

  // 2. 拉 fileTree 非空的行做 JS 侧分析
  const [rows] = await conn.query(
    `SELECT id, platform, title, linkStatus, fileTree, updatedAt
     FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL`
  )
  console.log(`\nfileTree 非空行数: ${rows.length}`)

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

  const byPlatform = {}
  const suspicious = []
  // 空目录：type=dir 但 children 缺失/为空 —— 「列出目录但没递归进去」的痕迹
  const countEmptyDirs = (node) => {
    if (!node) return 0
    if (node.type === 'dir' && (!node.children || node.children.length === 0)) {
      // 根目录空 children 不算（分享本身就是空目录）
      return 1
    }
    return (node.children || []).reduce((s, c) => s + countEmptyDirs(c), 0)
  }
  for (const r of rows) {
    let ft = r.fileTree
    if (typeof ft === 'string') { try { ft = JSON.parse(ft) } catch { continue } }
    const depth = calcDepth(ft.tree)
    const actualNodes = countNodes(ft.tree)
    const fc = ft.fileCount ?? null
    const emptyDirs = countEmptyDirs(ft.tree)
    const entry = byPlatform[r.platform] || (byPlatform[r.platform] = {
      total: 0, depth1: 0, depth2: 0, depth3plus: 0,
      fcGtNodes: 0, truncatedTrue: 0, truncatedFalse: 0, withEmptyDirs: 0, emptyDirTotal: 0,
      old_0903: 0, new_0908: 0
    })
    entry.total++
    if (depth <= 1) entry.depth1++
    else if (depth === 2) entry.depth2++
    else entry.depth3plus++
    if (fc != null && fc > actualNodes) entry.fcGtNodes++
    if (ft.truncated) entry.truncatedTrue++
    else entry.truncatedFalse++
    if (emptyDirs > 0) { entry.withEmptyDirs++; entry.emptyDirTotal += emptyDirs }
    const day = String(ft.probedAt || '').slice(0, 10)
    if (day <= '2026-09-07') entry.old_0903++
    else entry.new_0908++
    // 疑似样本：平台直出数量远大于实际抓到的节点（>1.5 倍且差值>=2）或空目录存在
    if ((fc != null && fc > actualNodes && (fc - actualNodes) >= 2 && fc / Math.max(actualNodes, 1) > 1.5) || emptyDirs > 0) {
      suspicious.push({ id: r.id, platform: r.platform, title: (r.title||'').slice(0,24), linkStatus: r.linkStatus, depth, actualNodes, fileCount: fc, truncated: ft.truncated, emptyDirs, probedAt: (ft.probedAt||'').slice(0,10) })
    }
  }

  console.log('\n===== 各平台文件树特征 =====')
  for (const [p, e] of Object.entries(byPlatform)) {
    console.log(`${p}: 树${e.total} 条(旧数据${e.old_0903}/新${e.new_0908}) | 深度1=${e.depth1} 深度2=${e.depth2} 深度3+=${e.depth3plus} | fileCount>实际节点=${e.fcGtNodes} | truncated真=${e.truncatedTrue} 假=${e.truncatedFalse} | 含空目录=${e.withEmptyDirs}(空目录共${e.emptyDirTotal})`)
  }

  console.log(`\n===== 疑似样本（${suspicious.length} 条，按平台各展示前 6） =====`)
  const perPlatform = {}
  for (const s of suspicious) {
    perPlatform[s.platform] = perPlatform[s.platform] || []
    if (perPlatform[s.platform].length < 6) {
      perPlatform[s.platform].push(s)
      console.log(`[${s.platform}] ${s.title} | st=${s.linkStatus} depth=${s.depth} nodes=${s.actualNodes} fc=${s.fileCount} trunc=${s.truncated} 空目录=${s.emptyDirs} 探测日=${s.probedAt}`)
    }
  }

  // 3. probedAt 时间分布（判断是否 09-08 百度递归实装前的旧数据）
  const [times] = await conn.query(
    `SELECT SUBSTRING(JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.probedAt')),1,10) AS day, COUNT(*) AS n
     FROM share WHERE deletedAt IS NULL AND fileTree IS NOT NULL
     GROUP BY day ORDER BY day DESC LIMIT 15`
  )
  console.log('\n===== probedAt 按日分布 =====')
  console.table(times)

  await conn.end()
})().catch(e => { console.error('FAIL:', e.message); process.exit(1) })
