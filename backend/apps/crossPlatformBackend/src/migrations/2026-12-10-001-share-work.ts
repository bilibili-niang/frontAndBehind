/**
 * 作品身份不可变改造（2026-12-10）
 *
 * 1. 新增 share_work 表：一行 = 一部作品，id 为不可变身份，URL /share/work/{id} 直接用它。
 * 2. share_item 加 workId 列 + 索引，全量回填（按 groupKey 去季分组，一组一个作品）。
 * 3. 回填校验通过后置 workId NOT NULL。
 *
 * 为什么这样设计：改造前作品身份 = 派生的 groupKey（t: 标题 / e: 外部 ID），重匹配 t:→e:
 * 时旧条目被硬删、身份消失，URL/收藏/sitemap 悬空。workId 与匹配状态解耦后恒不变。
 * 详见 .docs/12-10/作品身份不可变架构设计.md。
 *
 * 幂等：每张表/列/索引先探测再建；workId 非空的行不重复回填。
 * 回填用原生 SQL 在迁移内完成（迁移层不依赖 service 层），workKey 提取为 JS 纯函数，
 * 口径与 shared/itemGroupKey.ts 的 workKeyOfGroupKey 一致（e:/t: 键剥末段季号）。
 */
import { DataTypes, type QueryInterface } from 'sequelize'
import type { MigrationModule } from './types'

const WORK_TABLE = 'share_work'
const ITEM_TABLE = 'share_item'
const WORK_COL = 'workId'
const WORK_INDEX = 'idx_share_item_work'

type ItemRow = { id: string; groupKey: string; kind: string; title: string }

/** groupKey → workKey（去季）：与 workKeyOfGroupKey 同口径——e:/t: 键剥末段季号 */
function workKeyOf(groupKey: string): string | null {
  const k = String(groupKey ?? '')
  if (!k.startsWith('e:') && !k.startsWith('t:')) return null
  const idx = k.lastIndexOf(':')
  return idx > 2 ? k.slice(0, idx) : null
}

function newId(): string {
  return require('node:crypto').randomUUID().replace(/-/g, '')
}

const migration: MigrationModule = {
  async up(queryInterface: QueryInterface): Promise<void> {
    const qi: any = queryInterface

    // ---- 1. 建 share_work 表 ----
    const workDesc = await qi.describeTable(WORK_TABLE).catch(() => null)
    if (!workDesc) {
      await qi.createTable(WORK_TABLE, {
        id: { type: DataTypes.CHAR(32), allowNull: false, primaryKey: true },
        kind: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'other' },
        title: { type: DataTypes.STRING(200), allowNull: false },
        canonicalKey: { type: DataTypes.STRING(191), allowNull: false },
        status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0 },
        createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
      })
    }
    const workIndexes = (await qi.showIndex(WORK_TABLE).catch(() => [])) as Array<{ name?: string; Key_name?: string }>
    const hasWorkIdx = (n: string) => workIndexes.some(i => (i.name || i.Key_name) === n)
    if (!hasWorkIdx('idx_share_work_canonical')) {
      await qi.addIndex(WORK_TABLE, ['canonicalKey'], { name: 'idx_share_work_canonical' })
    }
    if (!hasWorkIdx('idx_share_work_status')) {
      await qi.addIndex(WORK_TABLE, ['status'], { name: 'idx_share_work_status' })
    }

    // ---- 2. share_item 加 workId 列 + 索引 ----
    const itemDesc = await qi.describeTable(ITEM_TABLE)
    if (!itemDesc[WORK_COL]) {
      await qi.addColumn(ITEM_TABLE, WORK_COL, {
        type: DataTypes.CHAR(32),
        allowNull: true,
        comment: '归属作品 id（share_work.id，不可变）'
      })
    }
    const itemIndexes = (await qi.showIndex(ITEM_TABLE).catch(() => [])) as Array<{ name?: string; Key_name?: string }>
    if (!itemIndexes.some(i => (i.name || i.Key_name) === WORK_INDEX)) {
      await qi.addIndex(ITEM_TABLE, [WORK_COL], { name: WORK_INDEX })
    }

    // ---- 3. 全量回填 ----
    // 只处理 workId 为空的条目（幂等；重跑不重复建作品）。
    const pending = (await qi.sequelize.query(
      `SELECT id, groupKey, kind, title FROM \`${ITEM_TABLE}\`
        WHERE \`${WORK_COL}\` IS NULL OR \`${WORK_COL}\` = ''`,
      { type: 'SELECT' }
    )) as unknown as ItemRow[]
    for (const r of pending) {
      const wk = workKeyOf(r.groupKey)
      if (!wk) continue
      // 同一作品（同 workKey）复用同一个 work 行——保证多季条目归属同一作品。
      const existing = (await qi.sequelize.query(
        `SELECT id FROM \`${WORK_TABLE}\` WHERE canonicalKey = :wk ORDER BY createdAt ASC LIMIT 1`,
        { replacements: { wk }, type: 'SELECT' }
      )) as unknown as Array<{ id: string }>
      let workId = existing?.[0]?.id
      if (!workId) {
        workId = newId()
        await qi.sequelize.query(
          `INSERT INTO \`${WORK_TABLE}\` (id, kind, title, canonicalKey, status, createdAt, updatedAt)
           VALUES (:id, :kind, :title, :wk, 0, NOW(), NOW())`,
          { replacements: { id: workId, kind: r.kind || 'other', title: r.title || '', wk } }
        )
      }
      await qi.sequelize.query(
        `UPDATE \`${ITEM_TABLE}\` SET \`${WORK_COL}\` = :workId WHERE id = :id`,
        { replacements: { workId, id: r.id } }
      )
    }

    // ---- 4. 校验：无 work 的 item 必须为 0（非法 groupKey 的条目无法归属，中止） ----
    const orphans = (await qi.sequelize.query(
      `SELECT COUNT(*) AS c FROM \`${ITEM_TABLE}\`
        WHERE \`${WORK_COL}\` IS NULL OR \`${WORK_COL}\` = ''`,
      { type: 'SELECT' }
    )) as unknown as Array<{ c: number }>
    if (Number(orphans?.[0]?.c || 0) > 0) {
      throw new Error(
        `[2026-12-10-001] 回填校验失败：仍有 ${orphans[0].c} 个条目无法归属作品（groupKey 非 e:/t: 键）。` +
        `请人工核查后再置 NOT NULL，本次迁移未改动这些行。`
      )
    }

    // ---- 5. 校验通过后置 NOT NULL ----
    const currentDesc = await qi.describeTable(ITEM_TABLE)
    if (currentDesc[WORK_COL] && currentDesc[WORK_COL].allowNull === true) {
      await qi.changeColumn(ITEM_TABLE, WORK_COL, {
        type: DataTypes.CHAR(32),
        allowNull: false,
        comment: '归属作品 id（share_work.id，不可变）'
      })
    }
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    const qi: any = queryInterface
    const itemDesc = await qi.describeTable(ITEM_TABLE).catch(() => ({}))
    if (itemDesc[WORK_COL]) await qi.removeColumn(ITEM_TABLE, WORK_COL).catch(() => undefined)
    await qi.dropTable(WORK_TABLE).catch(() => undefined)
  }
}

export default migration
