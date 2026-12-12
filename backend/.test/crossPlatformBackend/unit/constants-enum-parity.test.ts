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
 *   7. 响应信封字段集（2026-11-19 P0 拆虚假契约）
 *   8. Market 域契约（2026-11-19 P1 契约化）
 *   9. Auth/Permission 契约（2026-11-19 P2）
 *  10. Message/Resume/Pan-crawl 契约（2026-11-19 P3）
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
const FRONT_ICONS = read('frontApps/apps/admin/src/constants/platformIcons.ts')
const UI_RESOURCE_CARD = read('frontApps/packages/ui/src/components/resource-card/index.tsx')
const SHARE_ITEM_SCHEMA = read('backend/apps/crossPlatformBackend/src/schema/share/ShareItem.ts')
const META_ADMIN_CONTROLLER = read('backend/apps/crossPlatformBackend/src/controller/Share/ShareMetaAdminController.ts')

/** 抽取 `export const XXX = { ... } as const` 对象体的键集 */
function objectKeys(src: string, constName: string): string[] {
  const m = src.match(new RegExp(`export const ${constName} = \\{([^}]+)\\}`, 's'))
  assert.ok(m, `源码中应能定位 ${constName} 对象`)
  const keys = [...m[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)].map((x) => x[1])
  assert.ok(keys.length > 0, `${constName} 应抽到非空键集`)
  return keys.sort()
}

/** 抽取 `export const XXX = [...]` as const 数组的小写字符串值集（值可含连字符，如 link-check） */
function stringArrayValues(src: string, constName: string, min: number): string[] {
  const m = src.match(new RegExp(`export const ${constName} = \\[([^\\]]+)\\]`, 's'))
  assert.ok(m, `源码中应能定位 ${constName} 数组`)
  const values = [...m[1].matchAll(/'([a-z][a-z0-9_-]*)'/g)].map((x) => x[1])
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

test('META_SOURCES：契约真源值集稳定（含全部 8 来源）', () => {
  const sources = stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 8)
  // 2026-12-12 加入 hongguo（红果短剧免费 SDK 富化，见 .docs/12-12/短剧元数据多源兜底接入方案.md §11）
  assert.deepEqual(sources, ['anilist', 'bangumi', 'douban', 'game', 'googlebooks', 'hongguo', 'tmdb', 'youku'])
})

test('META_SOURCES re-export 链路：后端 shareEnums / 前端 @pkg/config 均从契约导出', () => {
  assertReexportFromContracts(BACKEND_ENUMS, ['META_SOURCES'], '后端 shareEnums.ts')
  assertReexportFromContracts(FRONT_CONFIG, ['META_SOURCES'], '@pkg/config/share.ts')
})

// ==================== 校验点 5：来源哨兵 ====================

test('来源漂移哨兵：ShareItem ITEM_EXTERNAL_SOURCE_VALUES 覆盖全部 META_SOURCES（game↔rawg 拼写互换）', () => {
  const itemValues = stringArrayValues(SHARE_ITEM_SCHEMA, 'ITEM_EXTERNAL_SOURCE_VALUES', 7)
  const expected = stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 8).map((s) => (s === 'game' ? 'rawg' : s)).sort()
  assert.deepEqual(itemValues, expected, 'item 侧外部来源与契约 meta 来源清单漂移（game↔rawg 互换后应全等）')
})

test('来源标签哨兵：admin TMDB_SOURCE_LABEL 覆盖全部来源 + custom', () => {
  const m = FRONT_STATUS.match(/export const TMDB_SOURCE_LABEL[^=]*= \{([^}]+)\}/s)
  assert.ok(m, 'admin constants 应有 TMDB_SOURCE_LABEL')
  const keys = [...m[1].matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)].map((x) => x[1])
  const expected = [...stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 8), 'custom']
  const missing = expected.filter((k) => !keys.includes(k))
  assert.deepEqual(missing, [], `TMDB_SOURCE_LABEL 缺失来源键: ${missing.join(',')}`)
})

test('来源标签哨兵：admin ITEM_EXTERNAL_SOURCE_TAG_LABEL 覆盖 item 侧全部外部来源（含 rawg/none）', () => {
  const m = FRONT_STATUS.match(/export const ITEM_EXTERNAL_SOURCE_TAG_LABEL[^=]*= \{([\s\S]*?)\n\}/)
  assert.ok(m, 'admin constants 应有 ITEM_EXTERNAL_SOURCE_TAG_LABEL')
  const keys = [...m[1].matchAll(/^\s*([a-z][a-z0-9_]*)\s*:/gm)].map((x) => x[1])
  const expected = [...stringArrayValues(CONTRACTS_SHARE, 'META_SOURCES', 8).map((s) => (s === 'game' ? 'rawg' : s)), 'custom', 'none']
  const missing = expected.filter((k) => !keys.includes(k))
  assert.deepEqual(missing, [], `ITEM_EXTERNAL_SOURCE_TAG_LABEL 缺失来源键: ${missing.join(',')}`)
})

test('来源 zod 派生哨兵：meta 搜索/绑定 DTO 的 source 必须 z.enum(META_SOURCES) 派生（手写数组漏 douban 回潮）', () => {
  const canonical = 'z.enum(META_SOURCES)'
  // meta-search(:142) 与 meta-manual-bind(:373) 两处 source 均须契约派生
  const sourceLines = META_ADMIN_CONTROLLER.split('\n').filter((l) => /^\s*source:\s*z\./.test(l))
  assert.ok(sourceLines.length >= 2, `meta controller 应有 ≥2 处 source 校验，实得 ${sourceLines.length}`)
  for (const line of sourceLines) {
    assert.ok(
      line.includes(canonical),
      `source DTO 手写字面值回潮（应 ${canonical}）：${line.trim()}`
    )
  }
  assert.ok(
    META_ADMIN_CONTROLLER.includes("from '@zandian/contracts'") && META_ADMIN_CONTROLLER.includes('META_SOURCES'),
    'meta controller 应从 @zandian/contracts 引 META_SOURCES 真源'
  )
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

// ==================== 校验点 7：响应信封字段集（2026-11-19 P0 拆虚假契约） ====================

const CONTRACTS_RESPONSE = read('backend/packages/contracts/src/response.ts')
const ADMIN_REQUEST = read('frontApps/apps/admin/src/api/request.ts')
const CORE_REQUEST = read('frontApps/packages/core/src/api/request.ts')
const MINI_REQUEST = read('mini-app/apps/admin/src/api/request.ts')

/** 抽取 PaginationData/UserMessageItem 等类型的键集（兼容 interface 与 type alias、含/不含泛型参数、含 optional `?`） */
function interfaceKeys(src: string, name: string): string[] {
  const m = src.match(new RegExp(`export (?:interface|type) ${name}(?:<[^>]*>)?\\s*=?\\s*\\{([\\s\\S]*?)\\n\\}`))
  assert.ok(m, `应能定位 ${name} 类型体`)
  const keys = [...m[1].matchAll(/^\s{2}(\w+)\??\s*:/gm)].map((x) => x[1])
  assert.ok(keys.length > 0, `${name} 应抽到非空键集`)
  return keys.sort()
}

test('信封字段集哨兵：contracts PaginationData = 5 字段净版（防冗余字段回潮）', () => {
  const keys = interfaceKeys(CONTRACTS_RESPONSE, 'PaginationData')
  assert.deepEqual(keys, ['current', 'pages', 'records', 'size', 'total'], 'PaginationData 字段集漂移（净版=records/total/current/size/pages?）')
  for (const banned of ['countId', 'maxLimit', 'optimizeCountSql', 'searchCount', 'orders']) {
    assert.ok(!keys.includes(banned), `PaginationData 出现 MyBatis 冗余字段 ${banned}——虚假契约回潮`)
  }
})

test('信封链路哨兵：admin/core request.ts 必须 re-export contracts（禁止改回本地 10 字段定义）', () => {
  for (const [name, src] of [['admin', ADMIN_REQUEST], ['core', CORE_REQUEST]] as const) {
    assert.ok(
      src.includes("from '@zandian/contracts'") && src.includes('PaginationData'),
      `${name} request.ts 应从 @zandian/contracts re-export PaginationData（真源分叉回潮）`
    )
    assert.ok(
      !/countId\s*:\s*string/.test(src),
      `${name} request.ts 出现本地 countId 字段定义——虚假契约回潮`
    )
  }
})

test('信封同步哨兵：mini-app request.ts 本地净版与 contracts 字段集一致（未接 link 的过渡约定）', () => {
  const mini = interfaceKeys(MINI_REQUEST, 'PaginationData')
  const truth = interfaceKeys(CONTRACTS_RESPONSE, 'PaginationData')
  assert.deepEqual(mini, truth, 'mini-app 本地 PaginationData 与 contracts 真源字段集漂移（11-18 拍板未接 link，须人工同步）')
})

// ==================== 校验点 8：Market 域契约（2026-11-19 P1 契约化） ====================

const CONTRACTS_MARKET = read('backend/packages/contracts/src/market.ts')
const MARKET_SERVICE = read('backend/apps/crossPlatformBackend/src/service/Market/MarketService.ts')
const FRONT_MARKET_CONST = read('frontApps/apps/admin/src/constants/market.ts')
const MARKET_CONTROLLER_TYPE = read('backend/apps/crossPlatformBackend/src/controller/Market/type.ts')
const MAIL_TEMPLATES = read('backend/apps/crossPlatformBackend/src/service/Market/mailTemplates.ts')

test('Market 方向键集哨兵：contracts MARKET_DIRECTIONS 含三方向（tech/bond/pan_market）', () => {
  const keys = stringArrayValues(CONTRACTS_MARKET, 'MARKET_DIRECTIONS', 3)
  assert.deepEqual(keys, ['bond_dividend_lowvol', 'pan_market', 'tech'], 'MARKET_DIRECTIONS 键集漂移')
})

test('Market 后端 re-export 哨兵：MarketService 必须从 contracts 引方向/动作/信心真源', () => {
  assert.ok(
    MARKET_SERVICE.includes("from '@zandian/contracts'") && MARKET_SERVICE.includes('DIRECTION_BENCHMARKS'),
    'MarketService 应从 @zandian/contracts 引 Market 真源（本地双写回潮）'
  )
  assert.ok(
    !/export const OUTLOOK_ACTIONS = \[/.test(MARKET_SERVICE),
    'MarketService 本地重复定义 OUTLOOK_ACTIONS——真源分叉回潮'
  )
})

test('Market 前端 re-export 哨兵：constants/market.ts 必须引 contracts DIRECTION_BENCHMARKS', () => {
  assert.ok(
    FRONT_MARKET_CONST.includes("from '@zandian/contracts'"),
    'constants/market.ts 应从 @zandian/contracts 引真源（benchmark 双写回潮）'
  )
})

test('Market zod 派生哨兵：controller/type.ts 的方向/槽位必须 z.enum(contracts 常量) 而非手写字面值', () => {
  assert.ok(
    MARKET_CONTROLLER_TYPE.includes('z.enum(MARKET_DIRECTIONS)') && MARKET_CONTROLLER_TYPE.includes('z.enum(MARKET_SLOTS)'),
    'Market zod 应从 contracts 常量派生（手写字面值会与真源漂移）'
  )
  assert.ok(
    !/key: z\.string\(\)\.min\(1\)\.max\(32\)\.describe\('方向 key/.test(MARKET_CONTROLLER_TYPE),
    'SubscriptionPutReq 方向 key 退化为裸 string——契约派生回潮'
  )
})

test('Market 邮件标签哨兵：mailTemplates DIRECTION_LABEL 覆盖全部 contracts 方向（防邮件裸显 key）', () => {
  const directions = stringArrayValues(CONTRACTS_MARKET, 'MARKET_DIRECTIONS', 3)
  const m = MAIL_TEMPLATES.match(/const DIRECTION_LABEL[^=]*= \{([^}]+)\}/)
  assert.ok(m, 'mailTemplates 应有 DIRECTION_LABEL')
  const keys = [...m[1].matchAll(/([a-z_0-9]+)\s*:/g)].map((x) => x[1])
  const missing = directions.filter((d) => !keys.includes(d))
  assert.deepEqual(missing, [], `DIRECTION_LABEL 缺失方向键: ${missing.join(',')}（邮件会裸显 key）`)
})

// ==================== 校验点 9：Auth/Permission 契约（2026-11-19 P2） ====================

const CONTRACTS_AUTH = read('backend/packages/contracts/src/auth.ts')
const CONTRACTS_PERMISSION = read('backend/packages/contracts/src/permission.ts')
const FRONT_USER_API = read('frontApps/apps/admin/src/api/user/index.ts')
const PERMISSION_CONTROLLER = read('backend/apps/crossPlatformBackend/src/controller/Permission/index.ts')

test('Auth 断链哨兵：contracts LoginResult 必含 roles/needChangePassword（前端消费前提）', () => {
  for (const key of ['roles', 'needChangePassword']) {
    assert.ok(CONTRACTS_AUTH.includes(key), `contracts LoginResult 缺 ${key}——断链回潮`)
  }
  assert.ok(
    FRONT_USER_API.includes("from '@zandian/contracts'") && FRONT_USER_API.includes('LoginResult'),
    'api/user 应从 contracts 引 LoginResult（手写 3 字段缩窄版回潮）'
  )
  assert.ok(
    FRONT_USER_API.includes('$changeOwnPassword'),
    'api/user 缺 $changeOwnPassword——强制改密链路断链回潮'
  )
})

test('Auth zod 文档哨兵：UserLoginRes 必含 roles/needChangePassword 声明', () => {
  const USER_TYPE = read('backend/apps/crossPlatformBackend/src/controller/User/type.ts')
  const loginBlock = USER_TYPE.match(/const UserLoginRes = commonResponse\(\{[\s\S]*?\n\}\)/)?.[0] ?? ''
  assert.ok(loginBlock.includes('roles'), 'UserLoginRes zod 缺 roles（文档-运行时脱节回潮）')
  assert.ok(loginBlock.includes('needChangePassword'), 'UserLoginRes zod 缺 needChangePassword')
})

test('Permission 码值哨兵：后端 controller 用 contracts PERMISSION_CODES（字面值双写回潮）', () => {
  assert.ok(
    PERMISSION_CONTROLLER.includes("from '@zandian/contracts'") && PERMISSION_CONTROLLER.includes('PERMISSION_CODES'),
    'Permission controller 应从 contracts 引码值常量'
  )
  assert.ok(
    !/const PERMISSION_MANAGE = 'permission:manage'/.test(PERMISSION_CONTROLLER),
    'PERMISSION_MANAGE 本地字面值定义回潮'
  )
})

test('Permission 前端显式码哨兵：routeMeta permission: 必须引 PERMISSION_CODES（4 处）', () => {
  const files = [
    'frontApps/apps/admin/src/views/permission/account/index.tsx',
    'frontApps/apps/admin/src/views/permission/list/index.tsx',
    'frontApps/apps/admin/src/views/permission/role/index.tsx',
    'frontApps/apps/admin/src/views/decoration/systempage/list/index.tsx'
  ]
  for (const rel of files) {
    const src = read(rel)
    assert.ok(
      src.includes('PERMISSION_CODES'),
      `${rel} 显式权限码应引 PERMISSION_CODES（字面值双写回潮）`
    )
  }
})

// ==================== 校验点 10：Message/Resume/Pan-crawl 契约（2026-11-19 P3） ====================

const CONTRACTS_MESSAGE = read('backend/packages/contracts/src/message.ts')
const CONTRACTS_RESUME = read('backend/packages/contracts/src/resume.ts')
const FRONT_MESSAGE_API = read('frontApps/apps/admin/src/api/message/index.ts')
const FRONT_PAN_CRAWL_STORE = read('frontApps/apps/admin/src/store/pan-crawl.ts')
const DELIVER_CONTROLLER = read('backend/apps/crossPlatformBackend/src/controller/Resume/DeliverController.ts')
const FRONT_DELIVER_VIEW = read('frontApps/packages/resume/src/views/resume/deliver/index.tsx')

test('Message 键集哨兵：contracts MESSAGE_TYPE_KEYS 含后端 JOB_TYPE_LOG_TAG 全部 key', () => {
  // 2026-12-10 加入 item-llm-match（条目页 LLM 识别并匹配），哨兵 7→8
  const keys = stringArrayValues(CONTRACTS_MESSAGE, 'MESSAGE_TYPE_KEYS', 8)
  assert.deepEqual(
    keys,
    ['ai-review', 'excel-import', 'file-tree-refresh', 'item-llm-match', 'link-check', 'passcode-recovery', 'tmdb-enrich', 'workflow'],
    'MESSAGE_TYPE_KEYS 键集漂移（历史 key passcode-recovery 保留供展示）'
  )
})

test('Message re-export 哨兵：前端 api/message 必须引 contracts（本地双写回潮）', () => {
  const flat = FRONT_MESSAGE_API.replace(/"/g, "'")
  assert.ok(
    flat.includes("from '@zandian/contracts'") && flat.includes('MESSAGE_TYPE_LABELS'),
    'api/message 应从 @zandian/contracts 引 MESSAGE_TYPE_LABELS（此前双写漏 excel-import/ai-review 两 key）'
  )
  assert.ok(
    !/export const MESSAGE_TYPE_LABELS[^=]*= \{/.test(flat),
    'api/message 本地重复定义 MESSAGE_TYPE_LABELS——真源分叉回潮'
  )
})

test('Message 结构哨兵：contracts UserMessageItem 为 10 字段完整版', () => {
  const keys = interfaceKeys(CONTRACTS_MESSAGE, 'UserMessageItem')
  assert.deepEqual(
    keys,
    ['content', 'createdAt', 'id', 'jobId', 'level', 'readAt', 'status', 'title', 'type', 'userId'],
    'UserMessageItem 字段集漂移（前端逐字段镜像后端表行）'
  )
})

test('Pan-crawl 订阅哨兵：store 不得手拼 pan-crawl:task key（改用 contracts buildEventKey 派生）', () => {
  assert.ok(
    FRONT_PAN_CRAWL_STORE.includes("from '@zandian/contracts'") && FRONT_PAN_CRAWL_STORE.includes('buildEventKey'),
    'pan-crawl store 应从 contracts 引 WS_EVENT + buildEventKey（手拼字符串无视后端白名单，新增 phase 前端无感知）'
  )
  assert.ok(
    !/subscribe\(`pan-crawl:task:/.test(FRONT_PAN_CRAWL_STORE),
    'pan-crawl store 手拼订阅 key 回潮'
  )
})

test('Resume 状态哨兵：contracts DELIVER_STATUS 数字枚举 0-4 与文案映射完整', () => {
  const block = CONTRACTS_RESUME.match(/export const DELIVER_STATUS = \{([\s\S]+?)\} as const/)?.[1] ?? ''
  for (const key of ['DELIVERING', 'VIEWED', 'INTERVIEW', 'REJECTED', 'OFFER']) {
    assert.ok(block.includes(key), `contracts DELIVER_STATUS 缺 ${key}`)
  }
  const labels = CONTRACTS_RESUME.match(/export const DELIVER_STATUS_LABELS = \{([\s\S]+?)\} as const/)?.[1] ?? ''
  for (const label of ['投递中', '已查看', '约面', '已拒', 'offer']) {
    assert.ok(labels.includes(label), `contracts DELIVER_STATUS_LABELS 缺文案「${label}」`)
  }
})

test('Resume 后端派生哨兵：DeliverController 不得本地定义状态枚举/文案（三处双写收敛）', () => {
  assert.ok(
    DELIVER_CONTROLLER.includes("from '@zandian/contracts'") && DELIVER_CONTROLLER.includes('DELIVER_STATUS'),
    'DeliverController 应从 contracts 引 DELIVER_STATUS 真源'
  )
  assert.ok(
    !/const DELIVER_STATUS = \{ DELIVERING/.test(DELIVER_CONTROLLER),
    'DeliverController 本地重复定义 DELIVER_STATUS——真源分叉回潮'
  )
  assert.ok(
    DELIVER_CONTROLLER.includes('isDeliverStatus'),
    'DeliverController zod status 校验应经 contracts isDeliverStatus（手写 z.literal 联合回潮）'
  )
})

test('Resume 前端派生哨兵：deliver 页 STATUS_OPTIONS 必须从 contracts 派生', () => {
  assert.ok(
    FRONT_DELIVER_VIEW.includes("from '@zandian/contracts'") && FRONT_DELIVER_VIEW.includes('DELIVER_STATUS_VALUES'),
    'deliver 页应从 contracts 引 DELIVER_STATUS_VALUES 派生选项（本地 STATUS_OPTIONS 双写回潮）'
  )
  assert.ok(
    !/const STATUS_OPTIONS = \[\s*\{ value: 0/.test(FRONT_DELIVER_VIEW),
    'deliver 页本地手写 STATUS_OPTIONS 数组——真源分叉回潮'
  )
})
