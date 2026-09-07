/**
 * 只读排查：文件树抽查样本的 link_check 元数据 + 近期检测行为
 * 用途：验证 2026-09-06 22:52-23:07 批量 linkCheckedAt 更新的来源
 */
import { createRequire } from 'node:module'
const require = createRequire('R:/frontAndBehind/backend/package.json')
const mysql = require('mysql2/promise')
import { readFileSync } from 'node:fs'

const env = readFileSync(new URL('../backend/apps/crossPlatformBackend/.env', import.meta.url), 'utf8')
const get = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1]?.trim()

const conn = await mysql.createConnection({
  host: get('DATABASE_HOST'),
  port: Number(get('DATABASE_PORT')),
  user: get('USER_NAME'),
  password: get('DATABASE_PASSWORD'),
  database: get('DATABASE_NAME'),
})

const ids = [
  'b0ea6114b7564a81983779136f24d5f8', // 少年派的奇幻漂流 夸克
  'ec34056b322c4c98bca81902bf036d06', // 少年派 百度
  '903c6915a94848eba4f0ba6fad396ace', // 钢铁森林 百度
  '6a1551a72edf42259b396efd62a8f4ca', // 温柔的叶子 夸克
  'a5bc2027801f4d1b84d9c3ff46ec7b58', // 小森林 阿里
]
const [rows] = await conn.execute(
  `SELECT id, title, platform, linkStatus AS link_status, linkCheckReason AS link_check_reason,
          linkCheckedAt AS link_checked_at,
          JSON_EXTRACT(fileTree, '$.probedAt') AS probed_at,
          JSON_EXTRACT(fileTree, '$.fileCount') AS ft_file_count,
          JSON_UNQUOTE(JSON_EXTRACT(fileTree, '$.tree.name')) AS tree_root,
          JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree.children')) AS tree_children,
          createdAt AS created_at, updatedAt AS updated_at
   FROM share WHERE id IN (?, ?, ?, ?, ?)`,
  ids
)
for (const r of rows) {
  console.log(JSON.stringify(r, null, 2))
}

// 全库文件树质量概览
const [stats] = await conn.execute(`
  SELECT platform,
         COUNT(*) AS total,
         SUM(fileTree IS NULL) AS no_tree,
         SUM(JSON_LENGTH(JSON_EXTRACT(fileTree, '$.tree.children')) = 0) AS empty_root_children,
         SUM(JSON_EXTRACT(fileTree, '$.fileCount') = 0) AS zero_file_count
  FROM share
  WHERE deletedAt IS NULL AND linkStatus = 1
  GROUP BY platform ORDER BY total DESC`)
console.log('=== 平台 x 树覆盖率（有效链接） ===')
for (const s of stats) console.log(JSON.stringify(s))

await conn.end()
