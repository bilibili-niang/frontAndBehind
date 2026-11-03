/**
 * 前后端契约同步校验（B18 防漂移批次新建）
 *
 * 背景：constants/share.ts 的 SHARE_STATUS / SHARE_SOURCE_TYPE / LINK_STATUS / WS_TOPIC_PREFIX
 * 属前后端人工同步契约，此前任一侧改动不会报错，只会静默失效（如 WS 订阅被后端
 * isAllowedEventKey 白名单拒绝、筛选枚举对不上库值）。本测试用 node:fs 只读两端源码文本，
 * 提取关键枚举/键集合做机器对照，跨工作区不 import、不执行业务代码。
 *
 * 运行：cd frontApps/apps/admin && pnpm exec vitest run ../../../.test/frontApps/unit/contract-sync.test.ts
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

const readSource = (rel: string) => readFileSync(path.join(repoRoot, rel), 'utf-8')

const FRONT_SHARE = readSource('frontApps/apps/admin/src/constants/share.ts')
const FRONT_PKG_CONFIG_SHARE = readSource('frontApps/packages/config/src/share.ts')
const BACKEND_ENUMS = readSource('backend/apps/crossPlatformBackend/src/config/shareEnums.ts')
const BACKEND_EVENT_KEY = readSource('backend/apps/crossPlatformBackend/src/realtime/eventKey.ts')

/** 从源码文本提取 `export const NAME = { ... }` 对象字面量的键值对（仅支持平铺对象，契约常量均为此形态） */
function extractObjectLiteral(source: string, name: string, label: string): Record<string, string | number> {
  const match = source.match(new RegExp(`export const ${name}\\s*=\\s*\\{([\\s\\S]*?)\\}`))
  expect(match, `源码中未找到 export const ${name}（${label}）`).toBeTruthy()
  const entries: Record<string, string | number> = {}
  const entryRe = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(?:'([^']*)'|(\d+))/g
  let m: RegExpExecArray | null
  while ((m = entryRe.exec(match![1])) !== null) {
    entries[m[1]] = m[2] !== undefined ? m[2] : Number(m[3])
  }
  return entries
}

/** 提取后端 eventKey.ts 里 `const XXX_KEY = /…/flags` 白名单正则的源文本与 flags。
 *  排除下划线开头的废弃正则（如 _SHARE_META_ENRICH_KEY 未挂进 isAllowedEventKey 白名单，
 *  计入会让「前端新增前缀而后端忘挂白名单」的漂移漏报） */
function extractBackendRegexes(source: string): RegExp[] {
  const regexes: RegExp[] = []
  const re = /const (?!_)[A-Z0-9_]+\s*=\s*\/(.+?)\/([a-z]*)\s*$/gm
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    regexes.push(new RegExp(m[1], m[2]))
  }
  return regexes
}

/** 提取后端 `createXxxEventKey = (...) => \`template\`` 构造函数模板 */
function extractBackendTemplates(source: string): Record<string, string> {
  const templates: Record<string, string> = {}
  const re = /export const (create\w+EventKey)\s*=\s*\([^)]*\)\s*=>\s*`([^`]+)`/g
  let m: RegExpExecArray | null
  while ((m = re.exec(source)) !== null) {
    templates[m[1]] = m[2]
  }
  return templates
}

/** 提取前端 taskEventKey 对象内 `key: (...) => \`template\`` 模板 */
function extractFrontTemplates(source: string, objectName: string): Record<string, string> {
  // 闭合括号锚定行首（\n}）：模板串内的 ${...} 含 }，非贪婪到首个 } 会截断对象体
  const body = source.match(new RegExp(`export const ${objectName}\\s*=\\s*\\{([\\s\\S]*?)\\n\\}`))
  expect(body, `源码中未找到 export const ${objectName}`).toBeTruthy()
  const templates: Record<string, string> = {}
  const re = /([A-Za-z_][A-Za-z0-9_]*)\s*:\s*\(([^)]*)\)\s*=>\s*`([^`]+)`/g
  let m: RegExpExecArray | null
  while ((m = re.exec(body![1])) !== null) {
    templates[m[1]] = m[3]
  }
  return templates
}

/** 模板归一化：前缀引用替换为字面量、id 占位（jobId/runId/taskId）统一为 ${id} */
function normalizeTemplate(tpl: string, prefixes: Record<string, string>): string {
  return tpl
    .replace(/\$\{WS_TOPIC_PREFIX\.(\w+)\}/g, (_, key) => prefixes[key] ?? `<missing:${key}>`)
    .replace(/\$\{(?:jobId|runId|taskId)\}/g, '${id}')
}

describe('前后端契约同步（防漂移）', () => {
  it('SHARE_STATUS 键值与后端 config/shareEnums.ts 一致', () => {
    const front = extractObjectLiteral(FRONT_SHARE, 'SHARE_STATUS', 'constants/share.ts')
    const backend = extractObjectLiteral(BACKEND_ENUMS, 'SHARE_STATUS', 'config/shareEnums.ts')
    expect(front).toEqual(backend)
  })

  it('SHARE_SOURCE_TYPE 键值与后端 config/shareEnums.ts 一致', () => {
    const front = extractObjectLiteral(FRONT_SHARE, 'SHARE_SOURCE_TYPE', 'constants/share.ts')
    const backend = extractObjectLiteral(BACKEND_ENUMS, 'SHARE_SOURCE_TYPE', 'config/shareEnums.ts')
    expect(front).toEqual(backend)
  })

  it('LINK_STATUS（前端真源 @pkg/config）与后端 config/shareEnums.ts 一致', () => {
    const front = extractObjectLiteral(FRONT_PKG_CONFIG_SHARE, 'LINK_STATUS', 'packages/config/src/share.ts')
    const backend = extractObjectLiteral(BACKEND_ENUMS, 'LINK_STATUS', 'config/shareEnums.ts')
    expect(front).toEqual(backend)
  })

  it('WS_TOPIC_PREFIX 每个前缀生成的订阅 key 均被后端 isAllowedEventKey 白名单接受', () => {
    const prefixes = extractObjectLiteral(FRONT_SHARE, 'WS_TOPIC_PREFIX', 'constants/share.ts')
    expect(Object.keys(prefixes).length, 'WS_TOPIC_PREFIX 不应为空').toBeGreaterThan(0)
    const backendRegexes = extractBackendRegexes(BACKEND_EVENT_KEY)
    expect(backendRegexes.length, '后端白名单正则不应为空').toBeGreaterThan(0)
    for (const [name, prefix] of Object.entries(prefixes)) {
      const probe = `${prefix}:b18-probe-id:progress`
      const accepted = backendRegexes.some((re) => re.test(probe))
      expect(accepted, `前端 WS_TOPIC_PREFIX.${name}（${prefix}）生成的 key 被后端白名单全部拒绝 = 订阅静默失效`).toBe(true)
    }
  })

  it('前端 taskEventKey 构造模板与后端 createXxxEventKey 模板同构', () => {
    const prefixes = extractObjectLiteral(FRONT_SHARE, 'WS_TOPIC_PREFIX', 'constants/share.ts')
    const frontTemplates = extractFrontTemplates(FRONT_SHARE, 'taskEventKey')
    expect(Object.keys(frontTemplates).length, 'taskEventKey 不应为空').toBeGreaterThan(0)
    const backendTemplates = extractBackendTemplates(BACKEND_EVENT_KEY)
    expect(Object.keys(backendTemplates).length, '后端构造函数不应为空').toBeGreaterThan(0)

    // 后端模板按归一化形态建索引（同一模板可能被多个构造函数共用）
    const backendByNorm = new Map<string, string[]>()
    for (const [fnName, tpl] of Object.entries(backendTemplates)) {
      const norm = normalizeTemplate(tpl, prefixes)
      backendByNorm.set(norm, [...(backendByNorm.get(norm) ?? []), fnName])
    }
    for (const [name, tpl] of Object.entries(frontTemplates)) {
      const norm = normalizeTemplate(tpl, prefixes)
      expect(backendByNorm.has(norm), `前端 taskEventKey.${name} 的模板「${norm}」在后端 eventKey.ts 无同构构造函数`).toBe(true)
    }
  })
})
