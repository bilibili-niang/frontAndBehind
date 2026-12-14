import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { LEGACY_FILES, MIGRATIONS, MIGRATION_TABLE } from '../../../../apps/crossPlatformBackend/src/migrations/manifest'

const migrationsDir = path.resolve(
  process.cwd(),
  'src/migrations'
)
const INFRA_FILES = new Set(['manifest.ts', 'runner.ts', 'types.ts', 'cli.ts', 'frozen-checksums.ts'])

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter(file => file.endsWith('.ts') && !INFRA_FILES.has(file))
    .sort()
}

test('迁移清单：磁盘上每个迁移文件都必须登记，且顺序与文件名一致', () => {
  const files = migrationFiles()
  const registered = MIGRATIONS.map(entry => entry.file)
  assert.deepEqual([...registered].sort(), files, '发现漏登记或幽灵登记')
  assert.deepEqual(registered, files, 'manifest 顺序必须按文件名排序（依赖顺序）')
  assert.equal(new Set(registered).size, registered.length, '迁移名不可重复')
  assert.equal(MIGRATION_TABLE, 'schema_migrations')
})

test('迁移清单：legacy 仅限历史白名单，新增迁移不得标 legacy', () => {
  const legacy = MIGRATIONS.filter(entry => entry.legacy).map(entry => entry.file)
  assert.deepEqual(legacy.sort(), [...LEGACY_FILES].sort())
  // 2026-12-06 起的新迁移必须受管；白名单里不得出现新文件
  assert.ok(legacy.every(file => file < '2026-12-01'), `legacy 白名单混入新迁移：${legacy.filter(f => f >= '2026-12-01')}`)
})

test('迁移清单：NOT NULL 无默认值的历史坑已被受管迁移覆盖', () => {
  const post = MIGRATIONS.filter(entry => entry.phase === 'post' && !entry.legacy).map(entry => entry.file)
  assert.deepEqual(post, [
    '2026-10-08-001-share-has-tree.ts',
    '2026-12-03-001-share-search-fulltext.ts',
    '2026-12-15-001-share-linkstatus-index.ts'
  ])
  const alignment = MIGRATIONS.find(entry => entry.file === '2026-12-06-001-schema-alignment.ts')
  assert.ok(alignment)
  assert.equal(alignment?.phase, 'pre')
  assert.equal(alignment?.legacy, false)
})

test('启动链哨兵：迁移必须在 sync 前/后分阶段执行，且记录表受孤儿清理保护', () => {
  const source = readFileSync(path.resolve(process.cwd(), 'src/utils/database-check.ts'), 'utf8')
  assert.match(source, /runMigrations\(sequelize, \{ phase: 'pre' \}\)/)
  assert.match(source, /runMigrations\(sequelize, \{ phase: 'post' \}\)/)
  assert.match(source, /keepList\.push\(MIGRATION_TABLE\)/)
  const preIndex = source.indexOf("phase: 'pre'")
  const syncIndex = source.indexOf('await syncDatabaseTables()')
  const postIndex = source.indexOf("phase: 'post'")
  assert.ok(preIndex < syncIndex && syncIndex < postIndex, '执行顺序必须是 pre → sync → post')
})
