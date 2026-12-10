/**
 * 迁移执行器（2026-12-06 建立）
 *
 * 设计要点：
 *   1. 执行记录表 schema_migrations：记录 name / checksum / kind / phase / appliedAt / durationMs
 *   2. legacy 条目首次登记基线，不重放（历史迁移有的不具备幂等性）
 *   3. managed 条目执行后登记；再次启动时 checksum 变化即 fail-fast，防止"改了已执行迁移"
 *   4. 分 pre / post 两阶段：pre 补列（sync 建索引前），post 补生成列/FULLTEXT（sync 不管）
 *   5. 所有 managed 迁移必须自身幂等——MySQL DDL 隐式提交，失败重跑不能残留半截状态
 *
 * 手动入口：pnpm adminBackend:migrate（见 cli.ts）；服务启动由 database-check.ts 调用。
 */

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { DataTypes, type QueryInterface, type Sequelize } from 'sequelize'
import { FROZEN_CHECKSUMS, frozenChecksumOf } from './frozen-checksums'
import { MIGRATIONS, MIGRATION_TABLE } from './manifest'
import type { MigrationEntry, MigrationPhase, MigrationRecord, RunSummary } from './types'

export type Logger = (message: string) => void

const defaultLogger: Logger = message => process.stdout.write(`${message}\n`)

/** 读取迁移文件源码算 checksum：源码态读 .ts，编译态读 .js，两者内容不同但各自稳定 */
export function checksumFor(entry: MigrationEntry): string {
  const candidates = [
    path.join(__dirname, entry.file),
    path.join(__dirname, entry.file.replace(/\.ts$/, '.js'))
  ]
  const file = candidates.find(candidate => existsSync(candidate))
  const content = file ? readFileSync(file) : entry.name
  return createHash('sha256').update(content).digest('hex')
}

export async function migrationTableExists(queryInterface: QueryInterface): Promise<boolean> {
  const tables = (await queryInterface.showAllTables().catch(() => [])) as string[]
  return tables.some(table => table.toLowerCase() === MIGRATION_TABLE.toLowerCase())
}

export async function ensureMigrationTable(queryInterface: QueryInterface): Promise<void> {
  if (await migrationTableExists(queryInterface)) return
  await queryInterface.createTable(MIGRATION_TABLE, {
    name: { type: DataTypes.STRING(120), primaryKey: true, allowNull: false },
    checksum: { type: DataTypes.CHAR(64), allowNull: false },
    kind: { type: DataTypes.STRING(16), allowNull: false },
    phase: { type: DataTypes.STRING(8), allowNull: false },
    appliedAt: { type: DataTypes.DATE, allowNull: false },
    durationMs: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
  })
}

export async function getMigrationRecords(queryInterface: QueryInterface): Promise<MigrationRecord[]> {
  if (!(await migrationTableExists(queryInterface))) return []
  const [rows] = await queryInterface.sequelize.query(
    `SELECT name, checksum, kind, phase, appliedAt, durationMs FROM \`${MIGRATION_TABLE}\` ORDER BY name`
  )
  return rows as MigrationRecord[]
}

async function writeRecord(queryInterface: QueryInterface, record: MigrationRecord): Promise<void> {
  await queryInterface.sequelize.query(
    `INSERT INTO \`${MIGRATION_TABLE}\` (name, checksum, kind, phase, appliedAt, durationMs)
     VALUES (:name, :checksum, :kind, :phase, :appliedAt, :durationMs)`,
    {
      replacements: {
        name: record.name,
        checksum: record.checksum,
        kind: record.kind,
        phase: record.phase,
        appliedAt: record.appliedAt,
        durationMs: record.durationMs
      }
    }
  )
}

export interface RunOptions {
  /** 只跑某阶段；不传 = 全部（CLI 用），启动流程分两次调用 */
  phase?: MigrationPhase | 'all'
  /** 只打印计划，不执行、不写记录 */
  dryRun?: boolean
  /** 显式接受已执行迁移的内容变更（仅更新 checksum，不重跑） */
  refreshChecksum?: boolean
  logger?: Logger
  /** 可注入迁移集合（测试/特殊部署用）；默认取 manifest 全量 */
  entries?: MigrationEntry[]
}

/** 执行迁移；返回本次实际执行/基线登记/跳过清单 */
export async function runMigrations(sequelize: Sequelize, options: RunOptions = {}): Promise<RunSummary> {
  const log = options.logger ?? defaultLogger
  const queryInterface = sequelize.getQueryInterface()
  await ensureMigrationTable(queryInterface)

  const records = await getMigrationRecords(queryInterface)
  const byName = new Map(records.map(record => [record.name, record]))
  const phase = options.phase ?? 'all'
  const entries = (options.entries ?? MIGRATIONS).filter(entry => phase === 'all' || entry.phase === phase)

  const summary: RunSummary = { executed: [], baselined: [], skipped: [], total: entries.length }

  for (const entry of entries) {
    const checksum = checksumFor(entry)
    const existing = byName.get(entry.name)

    if (existing) {
      if (!entry.legacy && existing.checksum !== checksum) {
        // 诊断（2026-12-10）：用冻结基线判定失配性质，避免把静默失配当成同一种错误。
        // 当前文件 checksum 命中发布基线 → 文件是权威版，库内旧值必是「草稿期先执行后改文件」→ 无害补档。
        // 未命中基线 → 文件内容已偏离发布版（可能被原地改动），禁止当作无害处理。
        const frozen = FROZEN_CHECKSUMS[entry.file]
        // 用规范化发布指纹判定（跨平台一致）；checksum 是运行时原始字节口径，仅用于展示与库记录比对。
        const releaseFingerprint = frozenChecksumOf(entry.file, __dirname)
        const matchesRelease = !!frozen && releaseFingerprint === frozen
        const expectedShort = existing.checksum.slice(0, 12)
        const actualShort = checksum.slice(0, 12)
        const diagnosis = matchesRelease
          ? `诊断：当前文件命中发布基线（指纹 ${frozen!.slice(0, 12)}…），库内 ${expectedShort}… 为草稿期旧值，属「草稿先执行后改文件」的无害补档。`
          : `诊断：当前文件${frozen ? `偏离发布基线（期望指纹 ${frozen.slice(0, 12)}…，实际 ${releaseFingerprint?.slice(0, 12) ?? '读取失败'}）` : '未登记发布基线'}，疑似已发布迁移被原地改动，属高风险。`

        if (!options.refreshChecksum) {
          throw new Error(
            `[迁移] ${entry.name}（${entry.phase}/${entry.legacy ? 'legacy' : 'managed'}）已执行且内容已变更` +
            `（期望 ${expectedShort}… / 实际 ${actualShort}…）。${diagnosis}` +
            '禁止修改已执行迁移，请新增迁移；确属草稿补档/格式化等无害改动，' +
            '先按 AGENTS.md「迁移 checksum 失配 SOP」核对 DDL 已落地，再用 --refresh-checksum 更新记录。'
          )
        }
        await queryInterface.sequelize.query(
          `UPDATE \`${MIGRATION_TABLE}\` SET checksum = :checksum WHERE name = :name`,
          { replacements: { checksum, name: entry.name } }
        )
        // 审计轨迹：明确打印每次刷新的 旧→新，杜绝无差别静默刷新（本次事故一口气刷了 4 条却无痕迹）。
        log(`[迁移] ${entry.name} checksum 已刷新：${expectedShort}… → ${actualShort}…（${matchesRelease ? '命中发布基线/草稿补档' : '偏离基线/请人工确认'}）`)
      }
      summary.skipped.push(entry.name)
      log(`[迁移] ${entry.name} 已执行，跳过`)
      continue
    }

    if (options.dryRun) {
      if (entry.legacy) summary.baselined.push(entry.name)
      else summary.executed.push(entry.name)
      log(`[迁移] ${entry.name} 待${entry.legacy ? '登记基线' : '执行'}（dry-run，未落库）`)
      continue
    }

    const startedAt = Date.now()
    if (entry.legacy) {
      log(`[迁移] ${entry.name} 登记历史基线（legacy，不重放）`)
      summary.baselined.push(entry.name)
    } else {
      log(`[迁移] ${entry.name} 执行中（${entry.phase}）`)
      await entry.module.up(queryInterface, DataTypes)
      summary.executed.push(entry.name)
      log(`[迁移] ${entry.name} 执行完成`)
    }

    await writeRecord(queryInterface, {
      name: entry.name,
      checksum,
      kind: entry.legacy ? 'legacy' : 'managed',
      phase: entry.phase,
      appliedAt: new Date(),
      durationMs: Date.now() - startedAt
    })
  }

  return summary
}

/** 回滚单个受管迁移：执行 down 并删除记录；legacy 基线禁止回滚 */
export async function rollbackMigration(
  sequelize: Sequelize,
  name: string,
  logger: Logger = defaultLogger,
  entries: MigrationEntry[] = MIGRATIONS
): Promise<void> {
  const queryInterface = sequelize.getQueryInterface()
  await ensureMigrationTable(queryInterface)
  const entry = entries.find(item => item.name === name)
  if (!entry) throw new Error(`[迁移] 未登记的迁移：${name}`)
  if (entry.legacy) throw new Error(`[迁移] ${name} 是历史基线，禁止回滚`)
  if (!entry.module.down) throw new Error(`[迁移] ${name} 未提供 down，无法回滚`)

  const records = await getMigrationRecords(queryInterface)
  if (!records.some(record => record.name === name)) {
    throw new Error(`[迁移] ${name} 尚未执行，无需回滚`)
  }

  await entry.module.down(queryInterface, DataTypes)
  await queryInterface.sequelize.query(
    `DELETE FROM \`${MIGRATION_TABLE}\` WHERE name = :name`,
    { replacements: { name } }
  )
  logger(`[迁移] ${name} 已回滚并移除执行记录`)
}
