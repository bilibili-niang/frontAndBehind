/**
 * resume.themeConfig.fontFamily='Inter' → 默认字体栈 回填（2026-11-17 简历样式与导出补全需求 §7）
 *
 * 背景：fontFamily 历史上是无 UI 的死字段，存量值全为被动默认 'Inter'（裸字体名，
 * 未安装 Inter 的环境会整串失效退化为浏览器默认衬线）。本期接入字体选择后契约升级为
 * 「完整 font-family 栈」（单源 constants/fonts.ts 的 DEFAULT_FONT_STACK），
 * 本脚本把存量 'Inter' 对齐新契约；非 'Inter' 值（未来手工导入的栈）不动。
 *
 * data 列为 JSON 文本：JSON_PARSE → 改 themeConfig.fontFamily → 回写字符串。
 * 仅动 fontFamily 一个键，其余内容原样保留。
 *
 * 运行（默认 dry-run）：
 *   cd backend/apps/crossPlatformBackend
 *   ../../node_modules/.bin/tsx ../../../.temp/resume-font-backfill/backfill.ts --apply
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const TAG = '[resume-font-backfill]'
const APPLY = process.argv.includes('--apply')
/** 与 frontApps/packages/resume/src/constants/fonts.ts 的 DEFAULT_FONT_STACK 保持一致（改栈两处同步） */
const DEFAULT_FONT_STACK =
  'Inter, -apple-system, "San Francisco", "Noto Sans SC", "Microsoft YaHei", sans-serif'

interface ResumeRow {
  id: string | number
  data: string
}

async function main(): Promise<void> {
  const appDir = path.resolve(__dirname, '../../backend/apps/crossPlatformBackend')
  const envText = readFileSync(path.join(appDir, '.env.development'), 'utf8')
  const env = Object.fromEntries(
    envText
      .split(/\r?\n/)
      .filter(l => /^[A-Za-z_]+=.*/.test(l))
      .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()])
  )
  const appRequire = createRequire(path.join(appDir, 'package.json'))
  const mysql = appRequire('mysql2/promise')
  const conn = await mysql.createConnection({
    host: process.env.BK_DB_HOST || env.DATABASE_HOST || '122.51.117.18',
    port: Number(process.env.BK_DB_PORT || env.DATABASE_PORT || 23303),
    user: env.USER_NAME || 'root',
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME,
    timezone: '+08:00',
    dateStrings: true
  })
  const q = async <T = any>(sql: string, p?: unknown[]): Promise<T[]> => {
    const [r] = await conn.query(sql, p)
    return r as T[]
  }

  const rows = await q<ResumeRow>(`SELECT id, data FROM resume ORDER BY id`)
  console.log(`${TAG} 扫描简历: ${rows.length} 行`)

  const plan: { id: string | number; before: string }[] = []
  let alreadyOk = 0
  let noTheme = 0
  let keepOther = 0
  for (const r of rows) {
    let doc: any
    try {
      doc = JSON.parse(r.data || '{}')
    } catch {
      console.log(`${TAG} 警告: id=${r.id} data 非法 JSON，跳过`)
      continue
    }
    const theme = doc?.themeConfig
    if (!theme || typeof theme !== 'object') {
      noTheme += 1
      continue
    }
    if (theme.fontFamily === DEFAULT_FONT_STACK) {
      alreadyOk += 1
      continue
    }
    if (theme.fontFamily === 'Inter' || theme.fontFamily === undefined || theme.fontFamily === null) {
      plan.push({ id: r.id, before: String(theme.fontFamily) })
    } else {
      keepOther += 1
      console.log(`${TAG} 保留非默认值 id=${r.id} fontFamily=${JSON.stringify(theme.fontFamily)}`)
    }
  }

  console.log(`${TAG} 待回填: ${plan.length} 行（已是默认: ${alreadyOk}，无 themeConfig: ${noTheme}，保留其他值: ${keepOther}）`)
  if (plan.length) console.log(`${TAG} 样例: ${plan.slice(0, 5).map(p => `${p.id}(${p.before})`).join(', ')}`)

  if (!APPLY) {
    console.log(`${TAG} [dry-run] 未加 --apply，不写库`)
    await conn.end()
    return
  }

  let updated = 0
  for (const p of plan) {
    const [rowsNow] = await conn.query(`SELECT data FROM resume WHERE id = ?`, [p.id])
    const cur = (rowsNow as any[])[0]?.data
    if (cur === undefined || cur === null) continue
    const doc = JSON.parse(cur)
    doc.themeConfig.fontFamily = DEFAULT_FONT_STACK
    await conn.query(`UPDATE resume SET data = ? WHERE id = ?`, [JSON.stringify(doc), p.id])
    updated += 1
  }
  console.log(`${TAG} 已更新 ${updated} 行`)

  // 复核：不应再有 'Inter'
  const left = await q<{ n: number }>(
    `SELECT COUNT(*) AS n FROM resume WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.themeConfig.fontFamily')) = 'Inter'`
  )
  console.log(`${TAG} 复核 fontFamily='Inter' 剩余: ${left[0].n} 行`)
  await conn.end()
}

main().catch(e => {
  console.error(`${TAG} 失败:`, e)
  process.exit(1)
})
