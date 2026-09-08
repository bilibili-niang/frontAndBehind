/**
 * 只读排查：share 表各平台 fileTree 覆盖率 + 百度树形态抽样
 * 用途：验证百度资源树爬取现状（2026-09-08 调研）
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire('Z:/frontAndBehind/backend/package.json')
const mysql = require('mysql2/promise')

const env = readFileSync(new URL('../backend/apps/crossPlatformBackend/.env', import.meta.url), 'utf8')
const get = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim()

const conn = await mysql.createConnection({
  host: get('DATABASE_HOST'),
  port: Number(get('DATABASE_PORT')),
  user: get('USER_NAME'),
  password: get('DATABASE_PASSWORD'),
  database: get('DATABASE_NAME'),
})

// 1. 各平台 fileTree 覆盖率
const [stats] = await conn.query(`
  SELECT platform,
         COUNT(*) AS total,
         SUM(CASE WHEN fileTree IS NOT NULL THEN 1 ELSE 0 END) AS hasTree,
         SUM(CASE WHEN linkStatus = 1 THEN 1 ELSE 0 END) AS valid
  FROM share WHERE deletedAt IS NULL GROUP BY platform ORDER BY total DESC`)
console.table(stats)

// 2. 百度有树样本的树形态：深度/条目数/truncated
const [baiduTrees] = await conn.query(`
  SELECT id, title,
         JSON_EXTRACT(fileTree, '$.fileCount') AS fileCount,
         JSON_EXTRACT(fileTree, '$.truncated') AS truncated,
         JSON_EXTRACT(fileTree, '$.probedAt') AS probedAt,
         JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree.children')) AS rootChildren,
         fileTree
  FROM share
  WHERE platform='BAIDU' AND deletedAt IS NULL AND fileTree IS NOT NULL
  ORDER BY linkCheckedAt DESC LIMIT 8`)

function treeDepth(n) {
  if (!n || typeof n !== 'object') return 0
  if (!n.children?.length) return 1
  return 1 + Math.max(...n.children.slice(0, 50).map(treeDepth))
}
function countAll(n) {
  if (!n || typeof n !== 'object') return 0
  return 1 + (n.children || []).reduce((a, c) => a + countAll(c), 0)
}
console.log('\n=== 百度 fileTree 样本形态 ===')
for (const r of baiduTrees) {
  let tree = null
  try { tree = typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree } catch {}
  const t = tree?.tree
  console.log(
    `${r.id.slice(0, 8)} "${String(r.title).slice(0, 20)}" 根子项=${r.rootChildren} 树深=${t ? treeDepth(t) : '-'} 实际节点=${t ? countAll(t) : '-'} fileCount=${r.fileCount} truncated=${r.truncated} probedAt=${r.probedAt}`
  )
}

// 3. 夸克对照样本
const [quarkTrees] = await conn.query(`
  SELECT id, title, JSON_EXTRACT(fileTree, '$.fileCount') AS fileCount,
         JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree.children')) AS rootChildren, fileTree
  FROM share
  WHERE platform='QUARK' AND deletedAt IS NULL AND fileTree IS NOT NULL
  ORDER BY linkCheckedAt DESC LIMIT 5`)
console.log('\n=== 夸克对照样本 ===')
for (const r of quarkTrees) {
  let tree = null
  try { tree = typeof r.fileTree === 'string' ? JSON.parse(r.fileTree) : r.fileTree } catch {}
  const t = tree?.tree
  console.log(
    `${r.id.slice(0, 8)} "${String(r.title).slice(0, 20)}" 根子项=${r.rootChildren} 树深=${t ? treeDepth(t) : '-'} 实际节点=${t ? countAll(t) : '-'} fileCount=${r.fileCount}`
  )
}

// 4. 百度最近 20 条 linkCheckReason 分布（看现行 baiduProber 的判定情况）
const [reasons] = await conn.query(`
  SELECT SUBSTRING_INDEX(linkCheckReason, ']', 2) AS reasonPrefix, COUNT(*) AS cnt
  FROM share WHERE platform='BAIDU' AND deletedAt IS NULL AND linkCheckReason IS NOT NULL
  GROUP BY reasonPrefix ORDER BY cnt DESC LIMIT 12`)
console.log('\n=== 百度 linkCheckReason 前缀分布 ===')
console.table(reasons)

await conn.end()
