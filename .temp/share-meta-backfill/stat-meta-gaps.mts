/**
 * 只读统计：远程库（admin_project）share 表两条数据缺口现状
 *  1) TMDB 元数据缺失：tmdbMeta IS NULL（排除 manualMatch=true，那类不该自动补）
 *     + notFound 过期（notFound=true 且 retrievedAt 超 7 天，可重查）
 *  2) 文件树缺失：活链（linkStatus=1）+ 无树（fileTree IS NULL 或 $.tree 为 JSON null）
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-meta-backfill/stat-meta-gaps.mts
 * 注意：勿设 NODE_ENV=development（会连本地 birthdayDb）
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const log = (msg: string) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })
  log(`已连库 ${process.env.DATABASE_NAME}@${process.env.DATABASE_HOST}`)

  const HAS_TREE = `(fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL)`

  const [total]: any = await conn.query(`SELECT COUNT(*) c FROM share WHERE deletedAt IS NULL AND sourceType='crawl'`)
  log(`crawl 资源总数: ${total[0].c}`)

  // ---- TMDB 缺口 ----
  const [noMeta]: any = await conn.query(`
    SELECT COUNT(*) c FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND tmdbMeta IS NULL AND (manualMatch = 0 OR manualMatch IS NULL)`)
  log(`TMDB 无 meta（非手动匹配）: ${noMeta[0].c}`)

  const [notFound]: any = await conn.query(`
    SELECT COUNT(*) c FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl'
       AND JSON_EXTRACT(tmdbMeta,'$.notFound') = true
       AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.retrievedAt')) < DATE_SUB(NOW(), INTERVAL 7 DAY)`)
  log(`notFound 已过期可重查: ${notFound[0].c}`)

  // 无 meta 的样本（看标题长啥样，判断 TMDB 能不能匹配）
  const [noMetaSample]: any = await conn.query(`
    SELECT id, title, platform, linkStatus FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND tmdbMeta IS NULL AND (manualMatch = 0 OR manualMatch IS NULL)
     ORDER BY createdAt DESC LIMIT 15`)
  log(`\n无 meta 样本（最新 15 条）:`)
  for (const r of noMetaSample) {
    log(`  [${r.platform} L${r.linkStatus}] ${String(r.title).slice(0, 50)}`)
  }

  // ---- 文件树缺口 ----
  const [noTree]: any = await conn.query(`
    SELECT COUNT(*) c FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND linkStatus = 1 AND NOT ${HAS_TREE}`)
  log(`\n活链无树: ${noTree[0].c}`)

  const [noTreeDead]: any = await conn.query(`
    SELECT COUNT(*) c FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND linkStatus != 1 AND NOT ${HAS_TREE}`)
  log(`失效链无树（跳过不补）: ${noTreeDead[0].c}`)

  const [noTreeSample]: any = await conn.query(`
    SELECT id, title, platform, extractCode, linkCheckReason FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND linkStatus = 1 AND NOT ${HAS_TREE}
     ORDER BY createdAt DESC LIMIT 15`)
  log(`\n活链无树样本（最新 15 条）:`)
  for (const r of noTreeSample) {
    log(`  [${r.platform} 码=${r.extractCode ?? '无'}] ${String(r.title).slice(0, 46)} | ${String(r.linkCheckReason ?? '').slice(0, 40)}`)
  }

  // 平台分布
  const [byPlat]: any = await conn.query(`
    SELECT platform, COUNT(*) c FROM share
     WHERE deletedAt IS NULL AND sourceType='crawl' AND linkStatus = 1 AND NOT ${HAS_TREE}
     GROUP BY platform`)
  log(`\n活链无树按平台: ${byPlat.map((r: any) => `${r.platform}=${r.c}`).join(' / ')}`)

  await conn.end()
}

main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
