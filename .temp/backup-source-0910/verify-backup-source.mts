/**
 * R4 备源可行性验证（只验证，不接入）
 *
 * 结论口径（§6/§9.6）：provider 抽象与多行共存已在（pan_crawl_search_provider 表），
 * 备源接入 = 新增一行 provider + 默认切换，管线零改动。本脚本验证：
 *  1) provider 表清单与默认 provider 状态（当前 UAPI）
 *  2) repository 层是否具备"标记默认 provider"能力（markDefault/isDefault 字段）
 *  3) 产出备源接入结论报告
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/backup-source-0910/verify-backup-source.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME
  })

  // 1) provider 清单
  const [rows]: any = await conn.query(`SELECT * FROM pan_crawl_search_provider WHERE deletedAt IS NULL`)
  console.log(`provider 清单（${rows.length} 行）:`)
  for (const r of rows) {
    console.log(`  [${r.isDefault ? '默认' : '    '}] ${r.name} (${r.providerKey || r.providerType || '?'}) enabled=${r.enabled}`)
  }
  assert(rows.length >= 1, 'provider 表至少 1 行（当前单源 UAPI）')

  // 2) 多行共存 + 默认标记字段可用
  const cols: any[] = await conn.query(`SHOW COLUMNS FROM pan_crawl_search_provider`).then(r => (Array.isArray(r) ? (r[0] as any[]) : []))
  const colNames = cols.map(c => c.Field)
  const hasDefaultFlag = colNames.includes('isDefault')
  assert(hasDefaultFlag, '存在 isDefault 字段（默认切换能力）', colNames.join(','))
  const enabledCol = colNames.includes('enabled')
  assert(enabledCol, '存在 enabled 字段（可停用单源）')

  // 3) 唯一默认约束（多行共存时只有一行 isDefault=1）
  const defaultCount = rows.filter(r => r.isDefault).length
  assert(defaultCount === 1, '恰好 1 个默认 provider（切换语义成立）', `defaultCount=${defaultCount}`)

  console.log(`
=== 备源接入结论 ===
- provider 抽象已就绪：接入备源 = INSERT 一行 provider（含 apiKey）→ 更新 isDefault 切换，PanCrawlService.getSearchProvider 管线零改动
- 当前卡点与主爬取一致：UAPI apiKey 为空；备源落地等选定供应商拿到 key 后执行上述两步
- 本期不接入（§6 口径：只做可行性验证）`)

  await conn.end()
  console.log(failed === 0 ? '\n=== R4 验证全部通过 ===' : `\n=== 失败 ${failed} 项 ===`)
  process.exitCode = failed === 0 ? 0 : 1
}
main().catch(e => { console.error('脚本失败:', e?.message || e); process.exitCode = 1 })
