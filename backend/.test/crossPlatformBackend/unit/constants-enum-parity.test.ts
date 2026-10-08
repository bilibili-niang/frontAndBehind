/**
 * 前后端枚举一致性校验（审查 2026-10-08 F9）
 *
 * 背景：AGENTS.md 约定状态枚举「后端 config/shareEnums.ts 与前端 constants 两处人工保持一致」
 * ——人工约定不可靠，本测试把约定变成机器校验。读源码文本正则抽键集比对
 * （前端 TS 文件含 vite 语法不可直接 import）。
 *
 * 覆盖三组枚举：
 *   SHARE_STATUS  后端 shareEnums.ts       ↔ 前端 admin constants/share.ts
 *   LINK_STATUS   后端 shareEnums.ts       ↔ 前端 @pkg/config/src/share.ts
 *   PLATFORM      后端 SHARE_PLATFORMS 值集 ↔ 前端 @pkg/config PLATFORM_LABELS 键集
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

// 不用 import.meta.url：tsx transform 下其指向不可靠；runner 也会重置 CWD——
// 按「包含标志文件」的候选目录探测仓库根，对任意运行方式鲁棒
const PROBE = 'backend/.test/crossPlatformBackend/unit/constants-enum-parity.test.ts'
const REPO_ROOT = [process.cwd(), resolve(process.cwd(), '../..'), resolve(process.cwd(), '../../..'), resolve(process.cwd(), '../../../..')]
  .map((d) => resolve(d))
  .find((d) => existsSync(resolve(d, PROBE)))
assert.ok(REPO_ROOT, `仓库根定位失败：候选 CWD 下都找不到 ${PROBE}（CWD=${process.cwd()}）`)
const read = (rel: string) => readFileSync(resolve(REPO_ROOT, rel), 'utf-8')

const BACKEND_ENUMS = read('backend/apps/crossPlatformBackend/src/config/shareEnums.ts')
const FRONT_STATUS = read('frontApps/apps/admin/src/constants/share.ts')
const FRONT_CONFIG = read('frontApps/packages/config/src/share.ts')

/** 抽取 `export const XXX = { ... } as const` 对象体的键集 */
function objectKeys(src: string, constName: string): string[] {
  const m = src.match(new RegExp(`export const ${constName} = \\{([^}]+)\\}`, 's'))
  assert.ok(m, `源码中应能定位 ${constName} 对象`)
  const keys = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1])
  assert.ok(keys.length > 0, `${constName} 应抽到非空键集`)
  return keys.sort()
}

/** 抽取后端 SHARE_PLATFORMS as const 数组的字符串值集 */
function platformValues(src: string): string[] {
  const m = src.match(/export const SHARE_PLATFORMS = \[([^\]]+)\]/s)
  assert.ok(m, '源码中应能定位 SHARE_PLATFORMS 数组')
  const values = [...m[1].matchAll(/'([A-Z][A-Z0-9_]*)'/g)].map((x) => x[1])
  assert.ok(values.length >= 8, `SHARE_PLATFORMS 应至少 8 个平台，实抽 ${values.length}`)
  return values.sort()
}

test('SHARE_STATUS：前后端键集一致（ONLINE/OFFLINE/DELETED）', () => {
  const backend = objectKeys(BACKEND_ENUMS, 'SHARE_STATUS')
  const front = objectKeys(FRONT_STATUS, 'SHARE_STATUS')
  assert.deepEqual(front, backend)
})

test('LINK_STATUS：后端枚举 ↔ @pkg/config 键集一致', () => {
  const backend = objectKeys(BACKEND_ENUMS, 'LINK_STATUS')
  const front = objectKeys(FRONT_CONFIG, 'LINK_STATUS')
  assert.deepEqual(front, backend)
})

test('PLATFORM：后端 SHARE_PLATFORMS 值集 ↔ @pkg/config PLATFORM_LABELS 键集一致', () => {
  const backendPlatforms = platformValues(BACKEND_ENUMS)
  const m = FRONT_CONFIG.match(/export const PLATFORM_LABELS[^=]*= \{([^}]+)\}/s)
  assert.ok(m, '@pkg/config 应能定位 PLATFORM_LABELS 对象')
  const frontPlatforms = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1]).sort()
  assert.deepEqual(frontPlatforms, backendPlatforms)
})

test('平台标签漂移哨兵：前端 admin PLATFORM_TAG_LABEL 不含白名单外的平台键', () => {
  const backendPlatforms = platformValues(BACKEND_ENUMS)
  const m = FRONT_STATUS.match(/export const PLATFORM_TAG_LABEL[^=]*= \{([^}]+)\}/s)
  assert.ok(m, 'admin constants 应有 PLATFORM_TAG_LABEL')
  const frontKeys = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1])
  const unknown = frontKeys.filter((k) => !backendPlatforms.includes(k))
  assert.deepEqual(unknown, [], `前端平台键超出后端枚举: ${unknown.join(',')}`)
})
