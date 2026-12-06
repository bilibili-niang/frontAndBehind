import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rollbackMigration, runMigrations } from '../../../../apps/crossPlatformBackend/src/migrations/runner'
import type { MigrationEntry, MigrationRecord } from '../../../../apps/crossPlatformBackend/src/migrations/types'

interface FakeDb {
  seq: any
  records: Array<MigrationRecord & { name: string }>
  calls: { createTable: number; up: string[]; down: string[] }
}

function createFakeDb(): FakeDb {
  const records: Array<MigrationRecord & { name: string }> = []
  const calls = { createTable: 0, up: [] as string[], down: [] as string[] }
  const queryInterface: any = {
    showAllTables: async () => (records.length > 0 ? ['schema_migrations'] : []),
    createTable: async () => { calls.createTable++ },
    sequelize: {
      query: async (sql: string, options?: any) => {
        const statement = String(sql).trim().toUpperCase()
        if (statement.startsWith('SELECT')) return [records.slice()]
        if (statement.startsWith('INSERT')) {
          records.push({ ...(options?.replacements ?? {}) })
          return [[], 1]
        }
        if (statement.startsWith('UPDATE')) {
          const target = records.find(record => record.name === options?.replacements?.name)
          if (target) Object.assign(target, options.replacements)
          return [[], 1]
        }
        if (statement.startsWith('DELETE')) {
          const index = records.findIndex(record => record.name === options?.replacements?.name)
          if (index >= 0) records.splice(index, 1)
          return [[], 1]
        }
        return [[], 0]
      }
    }
  }
  return { seq: { getQueryInterface: () => queryInterface }, records, calls }
}

function entries(): MigrationEntry[] {
  return [
    {
      file: '2026-01-01-001-old.ts',
      name: '2026-01-01-001-old',
      phase: 'pre',
      legacy: true,
      module: { up: async () => { throw new Error('legacy 不应被重放') } }
    },
    {
      file: '2026-12-06-001-new.ts',
      name: '2026-12-06-001-new',
      phase: 'pre',
      legacy: false,
      module: {
        up: async () => undefined,
        down: async () => undefined
      }
    },
    {
      file: '2026-12-07-001-post.ts',
      name: '2026-12-07-001-post',
      phase: 'post',
      legacy: false,
      module: { up: async () => undefined }
    }
  ]
}

test('runner 首次运行：legacy 只登记基线，managed 执行并落记录', async () => {
  const db = createFakeDb()
  const summary = await runMigrations(db.seq, { phase: 'pre', entries: entries(), logger: () => undefined })
  assert.deepEqual(summary.baselined, ['2026-01-01-001-old'])
  assert.deepEqual(summary.executed, ['2026-12-06-001-new'])
  assert.equal(summary.skipped.length, 0)
  assert.equal(db.records.length, 2)
  assert.equal(db.records.find(record => record.name.endsWith('-old'))?.kind, 'legacy')
  assert.equal(db.records.find(record => record.name.endsWith('-new'))?.kind, 'managed')
  assert.equal(db.calls.createTable, 1)
})

test('runner 再次运行：已登记条目全部跳过，不重复 up', async () => {
  const db = createFakeDb()
  await runMigrations(db.seq, { phase: 'pre', entries: entries(), logger: () => undefined })
  const callsBefore = db.records.map(record => record.checksum)
  const summary = await runMigrations(db.seq, { phase: 'pre', entries: entries(), logger: () => undefined })
  assert.equal(summary.executed.length, 0)
  assert.equal(summary.baselined.length, 0)
  assert.equal(summary.skipped.length, 2)
  assert.deepEqual(db.records.map(record => record.checksum), callsBefore)
})

test('runner 阶段隔离：pre 阶段不执行 post 迁移', async () => {
  const db = createFakeDb()
  await runMigrations(db.seq, { phase: 'pre', entries: entries(), logger: () => undefined })
  assert.ok(!db.records.some(record => record.name.endsWith('-post')))
  const post = await runMigrations(db.seq, { phase: 'post', entries: entries(), logger: () => undefined })
  assert.deepEqual(post.executed, ['2026-12-07-001-post'])
})

test('runner checksum 防篡改：已执行 managed 内容变更即失败，refresh 后才放行', async () => {
  const db = createFakeDb()
  await runMigrations(db.seq, { phase: 'pre', entries: entries(), logger: () => undefined })
  const target = db.records.find(record => record.name.endsWith('-new'))
  assert.ok(target)
  target!.checksum = 'tampered'

  await assert.rejects(
    runMigrations(db.seq, { phase: 'pre', entries: entries(), logger: () => undefined }),
    /内容已变更/
  )

  const refreshed = await runMigrations(db.seq, {
    phase: 'pre', entries: entries(), refreshChecksum: true, logger: () => undefined
  })
  assert.equal(refreshed.executed.length, 0)
  assert.notEqual(db.records.find(record => record.name.endsWith('-new'))?.checksum, 'tampered')
})

test('runner dry-run：不执行 up、不写记录', async () => {
  const db = createFakeDb()
  const summary = await runMigrations(db.seq, { phase: 'pre', entries: entries(), dryRun: true, logger: () => undefined })
  assert.deepEqual(summary.executed, ['2026-12-06-001-new'])
  assert.deepEqual(summary.baselined, ['2026-01-01-001-old'])
  assert.equal(db.records.length, 0)
})

test('runner 回滚：legacy 禁止回滚，managed 执行 down 并删除记录', async () => {
  const db = createFakeDb()
  const list = entries()
  await runMigrations(db.seq, { phase: 'pre', entries: list, logger: () => undefined })
  await assert.rejects(
    rollbackMigration(db.seq, '2026-01-01-001-old', () => undefined, list),
    /历史基线，禁止回滚/
  )
  await rollbackMigration(db.seq, '2026-12-06-001-new', () => undefined, list)
  assert.ok(!db.records.some(record => record.name.endsWith('-new')))
})
