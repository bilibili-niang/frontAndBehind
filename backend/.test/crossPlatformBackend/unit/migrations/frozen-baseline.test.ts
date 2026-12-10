import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import {
  FROZEN_CHECKSUMS,
  MIGRATION_INFRA_FILES,
  frozenChecksum,
  frozenChecksumOf
} from '../../../../apps/crossPlatformBackend/src/migrations/frozen-checksums'
import { MIGRATIONS } from '../../../../apps/crossPlatformBackend/src/migrations/manifest'

/**
 * 冻结基线哨兵（2026-12-10）
 *
 * 拦截两类回潮：
 *   1. 已发布迁移文件被原地改动（哪怕只是格式化）——校验发布指纹 === 基线
 *   2. 新增迁移未登记基线 / 基线有幽灵条目——校验集合一致
 *
 * 这是「发布后冻结」契约的机器约束。发布指纹先把 CRLF 归一为 LF 再 sha256，
 * 跨平台稳定（Windows 工作区 / Linux CI 得到相同值），不会因 checkout 换行符差异误报。
 */

const migrationsDir = path.resolve(process.cwd(), 'src/migrations')

test('冻结基线：磁盘上每个已登记迁移的发布指纹必须与基线一致（禁止原地改已发布迁移）', () => {
  const drifted: string[] = []
  for (const entry of MIGRATIONS) {
    const expected = FROZEN_CHECKSUMS[entry.file]
    const actual = frozenChecksumOf(entry.file, migrationsDir)
    if (!expected) {
      drifted.push(`${entry.file}: 未登记基线`)
    } else if (actual === null) {
      drifted.push(`${entry.file}: 文件缺失`)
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

test('冻结基线：发布指纹对换行符不敏感（CRLF 与 LF 得到同一值）', () => {
  const lf = 'line1\nline2\n'
  const crlf = 'line1\r\nline2\r\n'
  const cr = 'line1\rline2\r'
  assert.equal(frozenChecksum(lf), frozenChecksum(crlf))
  assert.equal(frozenChecksum(lf), frozenChecksum(cr))
})
