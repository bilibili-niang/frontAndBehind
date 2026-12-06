import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  assertNoDuplicateCodes,
  LEGACY_TYPE_MAP,
  mapLegacyPermissionType,
  REVERSE_TYPE_MAP
} from '../../../../apps/crossPlatformBackend/src/migrations/2026-12-06-001-schema-alignment'

test('权限类型映射：menu/button/api/section 与 PERMISSION_TYPE 对齐', () => {
  assert.equal(mapLegacyPermissionType('menu'), 1)
  assert.equal(mapLegacyPermissionType('section'), 2)
  assert.equal(mapLegacyPermissionType('button'), 3)
  assert.equal(mapLegacyPermissionType('api'), 4)
})

test('权限类型映射：未知类型安全降级为 api，双向映射无冲突', () => {
  assert.equal(mapLegacyPermissionType('unknown'), LEGACY_TYPE_MAP.api)
  for (const [numeric, legacyType] of Object.entries(REVERSE_TYPE_MAP)) {
    assert.equal(mapLegacyPermissionType(legacyType), Number(numeric))
  }
  assert.equal(new Set(Object.values(LEGACY_TYPE_MAP)).size, Object.keys(LEGACY_TYPE_MAP).length)
})

test('权限唯一码校验：无重复放行，重复时带样本信息报错', () => {
  assert.doesNotThrow(() => assertNoDuplicateCodes([]))
  assert.throws(
    () => assertNoDuplicateCodes([{ code: 'user:create', c: 2 }, { code: 'role:list', c: 3 }]),
    /user:create\(2\).*role:list\(3\)/
  )
})
