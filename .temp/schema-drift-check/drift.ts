/**
 * 模型声明列 vs 库实际列 漂移检查（只读，2026-11-13）
 *
 * 背景：生产 workflow definition 44 每 15 分钟失败
 *   `Unknown column 'promptVersion' in 'field list'`——模型 declare 了列、库里没有。
 *   根因是 initDatabase() 的 sequelize.sync() 只建新表不加列（见 utils/database-check.ts），
 *   结构变更必须走 src/migrations 手写迁移；5112bd45 加 promptVersion/hitLevel 时漏了迁移。
 *
 * 本脚本一次性扫全部已注册模型，列出「模型有、库没有」的列，避免逐个撞错。
 *
 * 实现：先设 DATABASE_* 环境变量再动态 import app 的 db.ts——db.ts 顶层按 env 建连，
 *       这样 48 个模型注册与连接一起生效，且无需从 .temp 解析 sequelize 包。
 *
 * 运行（默认指向生产库）：
 *   cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx ../../../.temp/schema-drift-check/drift.ts
 * 覆盖连接：DRIFT_DB_HOST / DRIFT_DB_PORT / DRIFT_DB_NAME / DRIFT_DB_USER / DRIFT_DB_PASS
 */

// 环境变量必须在 db.ts 被 import 之前写入（ESM 动态 import 才能保证顺序）
process.env.DATABASE_HOST = process.env.DRIFT_DB_HOST || '122.51.117.18'
process.env.DATABASE_PORT = process.env.DRIFT_DB_PORT || '23303'
process.env.DATABASE_NAME = process.env.DRIFT_DB_NAME || 'admin_project'
process.env.USER_NAME = process.env.DRIFT_DB_USER || 'root'
process.env.DATABASE_PASSWORD = process.env.DRIFT_DB_PASS || 'mysql_azHdJz'

async function main(): Promise<void> {
  const { default: db } = await import('@/config/db')
  const qi = db.getQueryInterface()

  const missing: Array<{ table: string; column: string; type: string; allowNull: boolean }> = []
  const extra: Array<{ table: string; column: string }> = []
  const noTable: string[] = []

  for (const [, model] of Object.entries(db.models)) {
    const tableName = (model as any).getTableName?.() as string
    if (!tableName) continue
    let desc: Record<string, any> | null = null
    try {
      desc = await qi.describeTable(tableName)
    } catch {
      noTable.push(tableName)
      continue
    }
    const attrs = (model as any).rawAttributes as Record<string, any>
    for (const [col, attr] of Object.entries(attrs)) {
      if (!desc[col]) {
        missing.push({
          table: tableName, column: col,
          type: String(attr.type?.key || attr.type),
          allowNull: attr.allowNull !== false
        })
      }
    }
    for (const col of Object.keys(desc)) {
      if (!attrs[col]) extra.push({ table: tableName, column: col })
    }
  }

  console.log('\n═══ 模型有、库没有（会导致运行期 Unknown column）═══')
  if (!missing.length) console.log('（无）')
  else console.table(missing)

  console.log('\n═══ 库有、模型没有（sync 不会删，仅提示）═══')
  if (!extra.length) console.log('（无）')
  else console.table(extra)

  if (noTable.length) {
    console.log('\n═══ 表不存在（sync 会自动建，提示）═══')
    console.log(noTable.join('\n'))
  }

  await db.close()
}

main().then(() => process.exit(0)).catch(e => { console.error('漂移检查失败:', e.message); process.exit(1) })
