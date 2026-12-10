import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { FROZEN_CHECKSUMS, MIGRATION_INFRA_FILES } from '../../../../apps/crossPlatformBackend/src/migrations/frozen-checksums'
import { MIGRATIONS } from '../../../../apps/crossPlatformBackend/src/migrations/manifest'
import { checksumFor } from '../../../../apps/crossPlatformBackend/src/migrations/runner'

/**
 * 冻结基线哨兵（2026-12-10）
 *
 * 拦截两类回潮：
 *   1. 已发布迁移文件被原地改动（哪怕只是格式化）——校验实际 checksum === 基线
 *   2. 新增迁移未登记基线 / 基线有幽灵条目——校验集合一致
 *
 * 这是「发布后冻结」契约的机器约束。checksumFor 口径与 runner 运行时一致，
 * 因此本测试红灯 == 生产环境 checksum 必然失配，不会误报。
 */

test('冻结基线：磁盘上每个已登记迁移的 checksum 必须与基线一致（禁止原地改已发布迁移）', () => {
  const drifted: string[] = []
  for (const entry of MIGRATIONS) {
    const actual = checksumFor(entry)
    const expected = FROZEN_CHECKSUMS[entry.file]
    if (!expected) {
      drifted.push(`${entry.file}: 未登记基线`)
    } else if (actual !== expected) {
      drifted.push(`${entry.file}: 基线 ${expected.slice(0, 12)}… ≠ 实际 ${actual.slice(0, 12)}…`)
    }
  }
  assert.deepEqual(
    drifted,
    [],
    `已发布迁移被改动或基线过期；结构变更请新增迁移文件，不要原地修改：\n${drifted.join('\n')}`
  )
})

test('冻结基线：基线集合必须精确覆盖所有迁移文件，无遗漏无幽灵', () => {
  const registered = MIGRATIONS.map(entry => entry.file).sort()
  const frozen = Object.keys(FROZEN_CHECKSUMS).sort()
  assert.deepEqual(frozen, registered, '基线与迁移清单必须一一对应')
})

test('冻结基线：基础设施文件不得混入基线', () => {
  for (const infra of MIGRATION_INFRA_FILES) {
    assert.ok(!(infra in FROZEN_CHECKSUMS), `基础设施文件 ${infra} 不应登记为迁移`)
  }
})

test('冻结基线：口径自检——sha256 源码字节与 runner.checksumFor 一致', () => {
  const entry = MIGRATIONS.find(item => !item.legacy)
  assert.ok(entry)
  const source = readFileSync(path.resolve(process.cwd(), 'src/migrations', entry!.file))
  const direct = createHash('sha256').update(source).digest('hex')
  assert.equal(direct, checksumFor(entry!), '冻结基线口径必须与运行时 checksumFor 逐字一致')
})
