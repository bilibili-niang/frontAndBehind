/**
 * 前后端枚举一致性校验（审查 2026-10-08 F9）
 *
 * 背景：AGENTS.md 约定状态枚举「后端 config/shareEnums.ts 与前端 constants 两处人工保持一致」
 * ——人工约定不可靠，本测试把约定变成机器校验。读源码文本正则抽键集比对
 * （前端 TS 文件含 vite 语法不可直接 import）。
 *
 * 覆盖枚举组：
 *   SHARE_STATUS   后端 shareEnums.ts       ↔ 前端 admin constants/share.ts
 *   LINK_STATUS    后端 shareEnums.ts       ↔ 前端 @pkg/config/src/share.ts
 *   PLATFORM_META  后端 SHARE_PLATFORMS 键集/SHARE_PLATFORM_LABELS 文本 ↔ @pkg/config PLATFORM_META（2026-10-27 收敛：
 *                  六源合一后前端文本真源；label 文本漂移曾实际发生 GOOGLE=GDrive/115网盘，本测试锁死）
 *   META_SOURCES   后端 shareEnums.ts       ↔ 前端 @pkg/config/src/share.ts（2026-10-09 元数据来源收口）
 *   来源漂移哨兵   ShareItem ITEM_EXTERNAL_SOURCE_VALUES / admin TMDB_SOURCE_LABEL / ITEM_EXTERNAL_SOURCE_TAG_LABEL
 *   平台挂靠哨兵   platformIcons PLATFORM_ICONS / @pkg/ui PLATFORM_CLASSES 键集 ⊆ 后端平台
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
const FRONT_ICONS = read('frontApps/apps/admin/src/views/share/home/components/WorkCardItem/platformIcons.ts')
const UI_RESOURCE_CARD = read('frontApps/packages/ui/src/components/resource-card/index.tsx')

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

/** 抽取后端 SHARE_PLATFORM_LABELS 的 键→文本 映射（平台标签文本真源） */
function backendPlatformLabels(src: string): Map<string, string> {
  const m = src.match(/export const SHARE_PLATFORM_LABELS: Record<SharePlatform, string> = \{([\s\S]+?)\n\}/)
  assert.ok(m, 'shareEnums 应能定位 SHARE_PLATFORM_LABELS 对象')
  const pairs = [...m[1].matchAll(/([A-Z][A-Z0-9_]*): '([^']+)'/g)]
  assert.ok(pairs.length >= 8, `SHARE_PLATFORM_LABELS 应至少 8 组，实抽 ${pairs.length}`)
  return new Map(pairs.map((p) => [p[1], p[2]]))
}

/** 抽取 @pkg/config PLATFORM_META 的 键→{label,short,tagColor}（前端平台文本真源） */
function platformMeta(src: string): Map<string, { label: string; short: string; tagColor: string }> {
  const m = src.match(/export const PLATFORM_META: Record<string, PlatformMeta> = \{([\s\S]+?)\n\}/)
  assert.ok(m, '@pkg/config 应能定位 PLATFORM_META 对象')
  const entries = [...m[1].matchAll(/([A-Z][A-Z0-9_]*): \{ label: '([^']+)', short: '([^']+)', tagColor: '([^']+)' \}/g)]
  assert.ok(entries.length >= 8, `PLATFORM_META 应至少 8 个平台，实抽 ${entries.length}`)
  return new Map(entries.map((e) => [e[1], { label: e[2], short: e[3], tagColor: e[4] }]))
}

/** 抽取「平台键 → 值」注册表对象的键集（PLATFORM_ICONS / PLATFORM_CLASSES 等挂靠层通用） */
function registryKeys(src: string, constName: string): string[] {
  const m = src.match(new RegExp(`(?:export const|const) ${constName}: Record<string, string> = \\{([^}]+)\\}`, 's'))
  assert.ok(m, `应能定位 ${constName} 对象`)
  const keys = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1])
  assert.ok(keys.length > 0, `${constName} 应抽到非空键集`)
  return keys.sort()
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

test('PLATFORM：后端 SHARE_PLATFORMS 值集 ↔ @pkg/config PLATFORM_META 键集一致', () => {
  const backendPlatforms = platformValues(BACKEND_ENUMS)
  const metaKeys = [...platformMeta(FRONT_CONFIG).keys()].sort()
  assert.deepEqual(metaKeys, backendPlatforms)
})

test('PLATFORM 标签文本：META.label ≡ 后端 SHARE_PLATFORM_LABELS（锁死 GDrive/115网盘 类漂移）', () => {
  const backendLabels = backendPlatformLabels(BACKEND_ENUMS)
  const meta = platformMeta(FRONT_CONFIG)
  const drift: string[] = []
  for (const [key, metaEntry] of meta) {
    const canonical = backendLabels.get(key)
    if (!canonical) { drift.push(`${key}: 后端无此平台`); continue }
    if (metaEntry.label !== canonical) drift.push(`${key}: '${metaEntry.label}' ≠ 后端 '${canonical}'`)
  }
  assert.deepEqual(drift, [], '平台标签文本漂移（label 必须与后端规范名一致；短名走 short 字段）')
})

// ==================== 元数据来源（2026-10-09 收口） ====================

const SHARE_ITEM_SCHEMA = read('backend/apps/crossPlatformBackend/src/schema/share/ShareItem.ts')

/** 抽取 `export const META_SOURCES = [...]` as const 数组的小写字符串值集 */
function metaSourceValues(src: string): string[] {
  const m = src.match(/export const META_SOURCES = \[([^\]]+)\]/s)
  assert.ok(m, '源码中应能定位 META_SOURCES 数组')
  const values = [...m[1].matchAll(/'([a-z][a-z0-9_]*)'/g)].map((x) => x[1])
  assert.ok(values.length >= 6, `META_SOURCES 应至少 6 个来源，实抽 ${values.length}`)
  return values.sort()
}

test('META_SOURCES：后端 shareEnums ↔ @pkg/config 值集一致', () => {
  assert.deepEqual(metaSourceValues(FRONT_CONFIG), metaSourceValues(BACKEND_ENUMS))
})

test('来源漂移哨兵：ShareItem ITEM_EXTERNAL_SOURCE_VALUES 覆盖全部 META_SOURCES（game↔rawg 拼写互换）', () => {
  const m = SHARE_ITEM_SCHEMA.match(/export const ITEM_EXTERNAL_SOURCE_VALUES = \[([^\]]+)\]/s)
  assert.ok(m, 'ShareItem 应能定位 ITEM_EXTERNAL_SOURCE_VALUES')
  const itemValues = [...m[1].matchAll(/'([a-z][a-z0-9_]*)'/g)].map((x) => x[1]).sort()
  const expected = metaSourceValues(BACKEND_ENUMS).map((s) => (s === 'game' ? 'rawg' : s)).sort()
  assert.deepEqual(itemValues, expected, 'item 侧外部来源与 meta 侧来源清单漂移（game↔rawg 互换后应全等）')
})

test('来源标签哨兵：admin TMDB_SOURCE_LABEL 覆盖全部来源 + custom', () => {
  const m = FRONT_STATUS.match(/export const TMDB_SOURCE_LABEL[^=]*= \{([^}]+)\}/s)
  assert.ok(m, 'admin constants 应有 TMDB_SOURCE_LABEL')
  const keys = [...m[1].matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)].map((x) => x[1])
  const expected = [...metaSourceValues(BACKEND_ENUMS), 'custom']
  const missing = expected.filter((k) => !keys.includes(k))
  assert.deepEqual(missing, [], `TMDB_SOURCE_LABEL 缺失来源键: ${missing.join(',')}`)
})

test('来源标签哨兵：admin ITEM_EXTERNAL_SOURCE_TAG_LABEL 覆盖 item 侧全部外部来源（含 rawg/none）', () => {
  // 值含嵌套 {}（{ label, color } 结构），捕获到行首 "} 收尾而非第一个内层右括号
  const m = FRONT_STATUS.match(/export const ITEM_EXTERNAL_SOURCE_TAG_LABEL[^=]*= \{([\s\S]*?)\n\}/)
  assert.ok(m, 'admin constants 应有 ITEM_EXTERNAL_SOURCE_TAG_LABEL')
  const keys = [...m[1].matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)].map((x) => x[1])
  const expected = [...metaSourceValues(BACKEND_ENUMS).map((s) => (s === 'game' ? 'rawg' : s)), 'custom', 'none']
  const missing = expected.filter((k) => !keys.includes(k))
  assert.deepEqual(missing, [], `ITEM_EXTERNAL_SOURCE_TAG_LABEL 缺失来源键: ${missing.join(',')}`)
})

// ==================== 平台挂靠哨兵（2026-10-27 平台元数据收敛） ====================

test('平台挂靠哨兵：platformIcons PLATFORM_ICONS 键 ⊆ 后端平台枚举', () => {
  const backendPlatforms = platformValues(BACKEND_ENUMS)
  const iconKeys = registryKeys(FRONT_ICONS, 'PLATFORM_ICONS')
  const unknown = iconKeys.filter((k) => !backendPlatforms.includes(k))
  assert.deepEqual(unknown, [], `PLATFORM_ICONS 含后端不存在的平台键: ${unknown.join(',')}（未收录平台应走 FALLBACK_PLATFORM_ICON）`)
})

test('平台挂靠哨兵：@pkg/ui PLATFORM_CLASSES 键 ⊆ 后端平台枚举', () => {
  const backendPlatforms = platformValues(BACKEND_ENUMS)
  const classKeys = registryKeys(UI_RESOURCE_CARD, 'PLATFORM_CLASSES')
  const unknown = classKeys.filter((k) => !backendPlatforms.includes(k))
  assert.deepEqual(unknown, [], `PLATFORM_CLASSES 含后端不存在的平台键: ${unknown.join(',')}`)
})
