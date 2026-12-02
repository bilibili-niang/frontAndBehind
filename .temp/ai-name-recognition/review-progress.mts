/**
 * 轻量进度查询：只读进度文件 + 生产库计数，不初始化数据库、不调 LLM，秒级返回
 * 运行（任意目录）：
 *   cd backend/apps/crossPlatformBackend
 *   npx tsx ../../../.temp/ai-name-recognition/review-progress.mts
 *   npx tsx ../../../.temp/ai-name-recognition/review-progress.mts --dry-run
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { readFileSync, existsSync } from 'node:fs'

const appDir = process.cwd()
const req = createRequire(path.join(appDir, 'package.json'))
const mysql = req('mysql2/promise')

function envVal(file: string, key: string): string {
  if (!existsSync(file)) return ''
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith(key + '=')) return line.slice(key.length + 1).trim()
  }
  return ''
}
const prodEnvFile = path.join(appDir, '.env.development')
const cfg = {
  host: envVal(prodEnvFile, 'DATABASE_HOST') || '122.51.117.18',
  port: Number(envVal(prodEnvFile, 'DATABASE_PORT') || 23303),
  user: envVal(prodEnvFile, 'USER_NAME') || 'root',
  password: envVal(prodEnvFile, 'DATABASE_PASSWORD'),
  database: envVal(prodEnvFile, 'DATABASE_NAME') || 'admin_project'
}
const dryRun = process.argv.includes('--dry-run')
const suffix = dryRun ? '.dryrun' : ''
const dir = path.resolve(appDir, '../../../.temp/ai-name-recognition')
const progressFile = path.join(dir, `review-unrecognized.progress${suffix}.jsonl`)
const reportFile = path.join(dir, `review-unrecognized.report${suffix}.jsonl`)

const done = new Map<string, any>()
if (existsSync(progressFile)) {
  for (const line of readFileSync(progressFile, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const j = JSON.parse(line)
      if (j.id) done.set(j.id, j)
    } catch { /* skip */ }
  }
}
const all = [...done.values()]
const ok = all.filter((j) => j.ok).length
const fail = all.filter((j) => !j.ok).length
const hits = all.reduce((n, j) => n + Number(String(j.detail ?? '').match(/hits=(\d+)/)?.[1] ?? 0), 0)

// 生产库当前仍未识别且符合筛选条件的条数（真实剩余）
const conn = await mysql.createConnection(cfg)
let remaining = -1
let notFoundNow = -1
try {
  const [rows]: any[] = await conn.query(`
    SELECT
      COUNT(DISTINCT s.id) AS n
    FROM share s, JSON_TABLE(s.aiReviewResult, '$.works[*]' COLUMNS (w JSON PATH '$')) jt
    WHERE s.aiReviewStatus IN ('passed','suspicious')
      AND JSON_LENGTH(s.aiReviewResult->'$.works') > 0
      AND (CAST(jt.w->>'$.notFound' AS CHAR)='true' OR CAST(jt.w->>'$.confidence' AS DECIMAL(3,2))<=0.5)
      AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(s.aiReviewResult,'$.engine')),'') <> 'manual-ai'`)
  remaining = Number(rows[0]?.n ?? 0)
  const [r2]: any[] = await conn.query('SELECT COUNT(*) n FROM share WHERE JSON_LENGTH(aiReviewResult->\'$.works\')>0')
  notFoundNow = Number(r2[0]?.n ?? 0)
} finally {
  await conn.end()
}

const total = done.size + remaining
const pct = total > 0 ? ((done.size / total) * 100).toFixed(1) : '0.0'
console.log(`\n=== 未识别资源重审进度${dryRun ? '（DRY-RUN）' : ''} ===`)
console.log(`总目标：${total} 条（已处理 ${done.size} + 剩余 ${remaining}）`)
console.log(`已处理：${done.size} 条（${pct}%）｜成功 ${ok}｜无命中/失败 ${fail}｜累计命中 works ${hits}`)
console.log(`报告：${reportFile}`)
if (all.length) {
  console.log('\n最近 10 条：')
  for (const j of all.slice(-10)) {
    const t = String(j.at ?? '').replace('T', ' ').slice(0, 19)
    const mark = j.ok ? '✅' : '⏭ '
    console.log(`  ${mark} ${t} ${String(j.id).slice(0, 8)} ${String(j.detail ?? '').slice(0, 90)}`)
  }
}
console.log('\n续跑命令： cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/review-unrecognized.mts --force')
console.log('')
