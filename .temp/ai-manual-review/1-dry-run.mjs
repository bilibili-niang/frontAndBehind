/**
 * 1-dry-run.mjs
 *
 * 目标：连生产腾讯云 MySQL（122.51.117.18:23303），核实 share 表「未审查」候选集
 * 规模与字段名，为后续手动审查落库铺路。
 *
 * 凭据：读 backend/apps/crossPlatformBackend/.env.development 的 DATABASE_*（这是远程 23303 的真实凭据）
 *
 * 运行（仓库根）：
 *   cd backend && node ../.temp/ai-manual-review/1-dry-run.mjs
 *
 * 不修改任何数据；只读。
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url)) // .temp/ai-manual-review
const ROOT = path.resolve(HERE, '..', '..')               // frontAndBehind
const ENV_FILE = path.join(ROOT, 'backend/apps/crossPlatformBackend/.env.development')
const BACKEND_PKG = path.join(ROOT, 'backend/package.json')

// mysql2 装在 backend/node_modules；用 createRequire 显式以 backend/package.json 为基准解析，
// 否则 ESM 会从脚本所在 .temp/ 目录向上找 node_modules（仓库根没 mysql2 依赖，会 ERR_MODULE_NOT_FOUND）
const require = createRequire(BACKEND_PKG)
const mysql = require('mysql2/promise')

// 简易 .env 解析（KEY=VALUE，注释行 # 开头）
const envKv = Object.fromEntries(
  readFileSync(ENV_FILE, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const [k, ...rest] = l.split('=')
      return [k.trim(), rest.join('=').trim()]
    }),
)

const cfg = {
  host: envKv.DATABASE_HOST,
  port: Number(envKv.DATABASE_PORT),
  user: envKv.USER_NAME,
  password: envKv.DATABASE_PASSWORD,
  database: envKv.DATABASE_NAME,
  timezone: '+08:00',
  charset: 'utf8mb4',
  connectTimeout: 8000,
}

console.log('==> 配置（来自 .env.development）')
console.log({ ...cfg, password: cfg.password ? '***' : '(empty)' })

const conn = await mysql.createConnection(cfg)
console.log('==> 连接 OK，开始探查')

// 1) 服务器身份 & 当前时间 & 数据库
{
  const [rows] = await conn.query("SELECT VERSION() v, DATABASE() d, USER() u, NOW() t_server")
  console.log('==> 1) 服务器身份')
  console.table(rows)
}

// 2) share 表审查相关列的物理列名（确认是 snake_case 还是 camelCase）
{
  const [cols] = await conn.query(
    `SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'share'
       AND COLUMN_NAME REGEXP '^(id|title|platform|sourceType|status|extractCode|fileTree|tmdbMeta|aiReview|createdAt|updatedAt|manualMatch|metaMatchStatus|url|viewCount|linkStatus|linkCheckedAt|searchQuery|source|taskId|deletedAt|hasTree|treeFileCount|treeTotalSize)$'
     ORDER BY ORDINAL_POSITION`,
    [cfg.database],
  )
  console.log('==> 2) share 表审查相关物理列名（实测是 camelCase）')
  console.table(cols)
}

// 3) 候选集规模（多种并列，看「未删除」的最合理解读）
//    生产 share 表存在 deletedAt 列（paranoid: true 落地）；aiReviewStatus 列也存在
{
  const [rows] = await conn.query(
    `SELECT
       COUNT(*) AS total,
       SUM(deletedAt IS NULL) AS not_softdeleted,
       SUM(status = 0) AS status_eq_0,
       SUM(status = 1) AS status_eq_1,
       SUM(status = 2) AS status_eq_2,
       SUM(status != 1) AS not_offline,
       SUM(aiReviewStatus IS NULL) AS review_is_null,
       SUM(status = 0 AND aiReviewStatus IS NULL) AS cand_a_status0_and_null,
       SUM(status != 1 AND aiReviewStatus IS NULL) AS cand_b_not_offline_and_null,
       SUM(status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL) AS cand_c_status0_null_nosoftdel
     FROM share`,
  )
  console.log('==> 3) 候选集规模（多口径）')
  console.table(rows[0])
}

// 4) 「上架中 + 未审查 + 未软删」候选的来源与时间分布
{
  const [rows] = await conn.query(
    `SELECT
       sourceType,
       COUNT(*) AS cnt,
       MIN(createdAt) AS oldest,
       MAX(createdAt) AS newest
     FROM share
     WHERE status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL
     GROUP BY sourceType
     ORDER BY cnt DESC`,
  )
  console.log('==> 4) 候选来源分组（status=0 + 未审 + 未软删）')
  console.table(rows)
}

// 5) 抽样 5 条候选看数据形态（标题/平台/文件树大小/TMDB 绑定情况）
{
  const [rows] = await conn.query(
    `SELECT
       id,
       LEFT(title, 60) AS title_short,
       platform,
       sourceType,
       LENGTH(fileTree) AS tree_bytes,
       tmdbMeta IS NOT NULL AS has_tmdb,
       manualMatch,
       metaMatchStatus,
       hasTree,
       treeFileCount,
       treeTotalSize,
       createdAt
     FROM share
     WHERE status = 0 AND aiReviewStatus IS NULL AND deletedAt IS NULL
     ORDER BY createdAt DESC
     LIMIT 5`,
  )
  console.log('==> 5) 抽样 5 条候选（最近 createdAt）')
  console.table(rows)
}

await conn.end()
console.log('==> dry-run 完成，未修改任何数据')