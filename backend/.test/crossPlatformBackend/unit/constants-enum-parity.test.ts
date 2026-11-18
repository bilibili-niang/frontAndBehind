/**
 * 前后端枚举一致性校验（审查 2026-10-08 F9 建立；2026-11-18 按 C02 契约治理重写）
 *
 * 背景：AGENTS.md 约定枚举常量「后端 config、前端 constants 两处人工保持一致」——
 * 人工约定不可靠，本测试把约定变成机器校验。读源码文本正则抽键集比对
 * （前端 TS 文件含 vite 语法不可直接 import）。
 *
 * 2026-11-04 C02 契约治理后真源结构（本测试的校验前提）：
 *   SHARE_STATUS / LINK_STATUS / SHARE_PLATFORMS 等核心枚举真源迁入 @zandian/contracts
 *   （backend/packages/contracts/src/share.ts），后端 shareEnums.ts、前端 constants/share.ts、
 *   前端 @pkg/config/share.ts 三端改为 re-export 维持导入路径零改动。
 *   因此旧版「从各端本地对象字面量抽键集比对」已失效——本版改为：
 *     (1) 直接校验契约真源文件；
 *     (2) 校验三端 re-export 链路完整（防止改回本地定义导致真源分叉）；
 *     (3) 保留仍有效的展示文本 / 来源 / 挂靠哨兵（这些未迁契约）。
 * 2026-11-18：META_SOURCES / SearchableMetaSource / TmdbMetaSource 亦下沉契约（三端 re-export），
 * 校验点 4 由「双端文本比对」升级为「契约真源 + 双端 re-export 链路」，校验点 5 改从契约真源抽值。
 *
 * 覆盖校验点：
 *   1. 契约核心枚举存在且稳定（SHARE_STATUS/LINK_STATUS/SHARE_PLATFORMS/META_SOURCES）
 *   2. re-export 链路完整（后端/前端 constants/前端 config 三端）
 *   3. PLATFORM 标签文本：后端 SHARE_PLATFORM_LABELS ↔ 前端 PLATFORM_META.label
 *      （锁死 GDrive/115网盘 类漂移——曾实际发生）
 *   4. META_SOURCES 契约真源稳定 + 双端 re-export 链路完整
 *   5. 来源哨兵：ShareItem ITEM_EXTERNAL_SOURCE_VALUES / TMDB_SOURCE_LABEL /
 *      ITEM_EXTERNAL_SOURCE_TAG_LABEL 覆盖全部契约来源
 *   6. 平台挂靠哨兵：platformIcons PLATFORM_ICONS / @pkg/ui PLATFORM_CLASSES 键 ⊆ 契约平台集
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

// ============ 源文件 ============
const CONTRACTS_SHARE = read('backend/packages/contracts/src/share.ts')
const BACKEND_ENUMS = read('backend/apps/crossPlatformBackend/src/config/shareEnums.ts')
const FRONT_STATUS = read('frontApps/apps/admin/src/constants/share.ts')
const FRONT_CONFIG = read('frontApps/packages/config/src/share.ts')
const FRONT_ICONS = read('frontApps/apps/admin/src/views/share/home/components/WorkCardItem/platformIcons.ts')
const UI_RESOURCE_CARD = read('frontApps/packages/ui/src/components/resource-card/index.tsx')
const SHARE_ITEM_SCHEMA = read('backend/apps/crossPlatformBackend/src/schema/share/ShareItem.ts')

/** 抽取 `export const XXX = { ... } as const` 对象体的键集 */
function objectKeys(src: string, constName: string): string[] {
  const m = src.match(new RegExp(`export const ${constName} = \\{([^}]+)\\}`, 's'))
  assert.ok(m, `源码中应能定位 ${constName} 对象`)
  const keys = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1])
  assert.ok(keys.length > 0, `${constName} 应抽到非空键集`)
  return keys.sort()
}

/** 抽取 `export const XXX = [...]` as const 数组的小写字符串值集 */
function stringArrayValues(src: string, constName: string, min: number): string[] {
  const m = src.match(new RegExp(`export const ${constName} = \\[([^\\]]+)\\]`, 's'))
  assert.ok(m, `源码中应能定位 ${constName} 数组`)
  const values = [...m[1].matchAll(/'([a-z][a-z0-9_]*)'/g)].map((x) => x[1])
  assert.ok(values.length >= min, `${constName} 应至少 ${min} 个值，实抽 ${values.length}`)
  return values.sort()
}

/** 抽取后端 SHARE_PLATFORMS as const 数组的字符串值集（大写平台键） */
function platformValues(src: string): string[] {
  const m = src.match(/export const SHARE_PLATFORMS = \[([^\]]+)\]/s)
  assert.ok(m, '源码中应能定位 SHARE_PLATFORMS 数组')
  const values = [...m[1].matchAll(/'([A-Z][A-Z0-9_]*)'/g)].map((x) => x[1])
  assert.ok(values.length >= 8, `SHARE_PLATFORMS 应至少 8 个平台，实抽 ${values.length}`)
  return values.sort()
}

/** 抽取后端 SHARE_PLATFORM_LABELS 的 键→文本 映射 */
function backendPlatformLabels(src: string): Map<string, string> {
  const m = src.match(/export const SHARE_PLATFORM_LABELS: Record<SharePlatform, string> = \{([\s\S]+?)\n\}/)
  assert.ok(m, 'shareEnums 应能定位 SHARE_PLATFORM_LABELS 对象')
  const pairs = [...m[1].matchAll(/([A-Z][A-Z0-9_]*): '([^']+)'/g)]
  assert.ok(pairs.length >= 8, `SHARE_PLATFORM_LABELS 应至少 8 组，实抽 ${pairs.length}`)
  return new Map(pairs.map((p) => [p[1], p[2]]))
}

/** 抽取 @pkg/config PLATFORM_META 的 键→{label,short,tagColor} */
function platformMeta(src: string): Map<string, { label: string; short: string; tagColor: string }> {
  const m = src.match(/export const PLATFORM_META: Record<string, PlatformMeta> = \{([\s\S]+?)\n\}/)
  assert.ok(m, '@pkg/config 应能定位 PLATFORM_META 对象')
  const entries = [...m[1].matchAll(/([A-Z][A-Z0-9_]*): \{ label: '([^']+)', short: '([^']+)', tagColor: '([^']+)' \}/g)]
  assert.ok(entries.length >= 8, `PLATFORM_META 应至少 8 个平台，实抽 ${entries.length}`)
  return new Map(entries.map((e) => [e[1], { label: e[2], short: e[3], tagColor: e[4] }]))
}

/** 抽取「平台键 → 值」注册表对象的键集（PLATFORM_ICONS / PLATFORM_CLASSES 挂靠层通用） */
function registryKeys(src: string, constName: string): string[] {
  const m = src.match(new RegExp(`(?:export const|const) ${constName}: Record<string, string> = \\{([^}]+)\\}`, 's'))
  assert.ok(m, `应能定位 ${constName} 对象`)
  const keys = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1])
  assert.ok(keys.length > 0, `${constName} 应抽到非空键集`)
  return keys.sort()
}

/** 断言某文件把指定常量集合从契约包 re-export（而非本地定义） */
function assertReexportFromContracts(src: string, constNames: string[], label: string) {
  const lines = src.split('\n').filter((l) => /^export \{.*\} from '@zandian\/contracts'/.test(l))
  const exported = new Set(lines.flatMap((l) => [...l.matchAll(/\b([A-Z][A-Z0-9_]*)\b/g)].map((x) => x[1])))
  const missing = constNames.filter((n) => !exported.has(n))
  assert.deepEqual(missing, [], `${label} 未从 @zandian/contracts re-export: ${missing.join(',')}（禁止改回本地定义导致真源分叉）`)
}

// ==================== 校验点 1：契约真源 ====================

test('契约真源：SHARE_STATUS 键集稳定（ONLINE/OFFLINE/DELETED）', () => {
  assert.deepEqual(objectKeys(CONTRACTS_SHARE, 'SHARE_STATUS'), ['DELETED', 'OFFLINE', 'ONLINE'])
})

test('契约真源：LINK_STATUS 键集稳定（UNCHECKED/VALID/INVALID/ERROR）', () => {
  assert.deepEqual(objectKeys(CONTRACTS_SHARE, 'LINK_STATUS'), ['ERROR', 'INVALID', 'UNCHECKED', 'VALID'])
})

test('契约真源：SHARE_PLATFORMS 至少 8 个平台且含关键项', () => {
  const platforms = platformValues(CONTRACTS_SHARE)
  assert.ok(platforms.length >= 8, `平台数不足：${platforms.length}`)
  for (const key of ['ALIYUN', 'QUARK', 'BAIDU', 'GOOGLE', 'OTHER']) {
    assert.ok(platforms.includes(key), `SHARE_PLATFORMS 缺少 ${key}`)
  }
})

// ==================== 校验点 2：re-export 链路 ====================

test('re-export 链路：后端 shareEnums 从契约 re-export 核心枚举', () => {
  assertReexportFromContracts(BACKEND_ENUMS, ['SHARE_STATUS', 'LINK_STATUS', 'SHARE_PLATFORMS'], '后端 shareEnums.ts')
})

test('re-export 链路：前端 constants/share 从契约 re-export 状态枚举', () => {
  assertReexportFromContracts(FRONT_STATUS, ['SHARE_STATUS', 'LINK_STATUS'], '前端 constants/share.ts')
})

test('re-export 链路：前端 @pkg/config 从契约 re-export 平台与链接状态', () => {
  assertReexportFromContracts(FRONT_CONFIG, ['LINK_STATUS', 'SHARE_PLATFORMS'], '@pkg/config/share.ts')
})

// ==================== 校验点 3：平台文本一致 ====================

test('PLATFORM 标签文本：后端 SHARE_PLATFORM_LABELS ≡ 前端 PLATFORM_META.label（锁死 GDrive/115网盘 类漂移）', () => {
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

test('PLATFORM 键集：后端 SHARE_PLATFORMS ≡ 前端 PLATFORM_META 键集', () => {
  assert.deepEqual([...platformMeta(FRONT_CONFIG).keys()].sort(), platformValues(CONTRACTS_SHARE))
})

// ==================== 校验点 4：META_SOURCES 契约真源 + 双端 re-export ====================

test('META_SOURCES：契约真源值集稳定（含全部 7 来源）', () => {
  const sources = stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 7)
  assert.deepEqual(sources, ['anilist', 'bangumi', 'douban', 'game', 'googlebooks', 'tmdb', 'youku'])
})

test('META_SOURCES re-export 链路：后端 shareEnums / 前端 @pkg/config 均从契约导出', () => {
  assertReexportFromContracts(BACKEND_ENUMS, ['META_SOURCES'], '后端 shareEnums.ts')
  assertReexportFromContracts(FRONT_CONFIG, ['META_SOURCES'], '@pkg/config/share.ts')
})

// ==================== 校验点 5：来源哨兵 ====================

test('来源漂移哨兵：ShareItem ITEM_EXTERNAL_SOURCE_VALUES 覆盖全部 META_SOURCES（game↔rawg 拼写互换）', () => {
  const itemValues = stringArrayValues(SHARE_ITEM_SCHEMA, 'ITEM_EXTERNAL_SOURCE_VALUES', 6)
  const expected = stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 7).map((s) => (s === 'game' ? 'rawg' : s)).sort()
  assert.deepEqual(itemValues, expected, 'item 侧外部来源与契约 meta 来源清单漂移（game↔rawg 互换后应全等）')
})

test('来源标签哨兵：admin TMDB_SOURCE_LABEL 覆盖全部来源 + custom', () => {
  const m = FRONT_STATUS.match(/export const TMDB_SOURCE_LABEL[^=]*= \{([^}]+)\}/s)
  assert.ok(m, 'admin constants 应有 TMDB_SOURCE_LABEL')
  const keys = [...m[1].matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)].map((x) => x[1])
  const expected = [...stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 7), 'custom']
  const missing = expected.filter((k) => !keys.includes(k))
  assert.deepEqual(missing, [], `TMDB_SOURCE_LABEL 缺失来源键: ${missing.join(',')}`)
})

test('来源标签哨兵：admin ITEM_EXTERNAL_SOURCE_TAG_LABEL 覆盖 item 侧全部外部来源（含 rawg/none）', () => {
  const m = FRONT_STATUS.match(/export const ITEM_EXTERNAL_SOURCE_TAG_LABEL[^=]*= \{([\s\S]*?)\n\}/)
  assert.ok(m, 'admin constants 应有 ITEM_EXTERNAL_SOURCE_TAG_LABEL')
  const keys = [...m[1].matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)].map((x) => x[1])
  const expected = [...stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 7).map((s) => (s === 'game' ? 'rawg' : s)), 'custom', 'none']
  const missing = expected.filter((k) => !keys.includes(k))
  assert.deepEqual(missing, [], `ITEM_EXTERNAL_SOURCE_TAG_LABEL 缺失来源键: ${missing.join(',')}`)
})

// ==================== 校验点 6：平台挂靠哨兵 ====================

test('平台挂靠哨兵：platformIcons PLATFORM_ICONS 键 ⊆ 契约平台集', () => {
  const platforms = platformValues(CONTRACTS_SHARE)
  const iconKeys = registryKeys(FRONT_ICONS, 'PLATFORM_ICONS')
  const unknown = iconKeys.filter((k) => !platforms.includes(k))
  assert.deepEqual(unknown, [], `PLATFORM_ICONS 含契约不存在的平台键: ${unknown.join(',')}（未收录平台应走 FALLBACK_PLATFORM_ICON）`)
})

test('平台挂靠哨兵：@pkg/ui PLATFORM_CLASSES 键 ⊆ 契约平台集', () => {
  const platforms = platformValues(CONTRACTS_SHARE)
  const classKeys = registryKeys(UI_RESOURCE_CARD, 'PLATFORM_CLASSES')
  const unknown = classKeys.filter((k) => !platforms.includes(k))
  assert.deepEqual(unknown, [], `PLATFORM_CLASSES 含契约不存在的平台键: ${unknown.join(',')}`)
})
