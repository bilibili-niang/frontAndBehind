/**
 * CI 对账（权限体系重建 P3-2，需求 §6.1 / §10 执行清单）：
 * permission-manifest.json（Vite 权限收集插件产出，随仓库提交）一致性断言。
 *
 * 断言面：
 *   ① 结构完整且 pages 非空（插件产出缺失/空 = 收集链路坏了，直接红）
 *   ② 权限码格式 `域:动作`（全小写）+ module 与码冒号前缀一致（§2.4 跨域以码为准）
 *   ③ 页面码全局唯一（2026-11-18 实测教训：decoration:list 撞码静默吞掉一个页面）
 *   ④ 防悬空：每个 section/action 码的域必须有对应 page 码
 *      （镜像后端「授权 action 自动补同域 page」的前端侧约束——页面码缺失 = UI 按钮永远无法
 *       通过配置端授权，因为父页面权根本不存在）
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm exec cross-env NODE_ENV=test dotenv -e .env -- \
 *   tsx --test ../../.test/crossPlatformBackend/unit/permission-manifest-reconcile.test.ts
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const MANIFEST_PATH = path.resolve(__dirname, '../../../../frontApps/apps/admin/permission-manifest.json')

interface ManifestPage { path: string; code: string; title?: string }
interface ManifestEntry { code: string; module?: string; file?: string }
interface Manifest {
  generatedAt?: string
  pages?: ManifestPage[]
  sections?: ManifestEntry[]
  actions?: ManifestEntry[]
}

const CODE_RE = /^[a-z][a-z0-9-]*:[a-z0-9-]+$/

const loadManifest = (): Manifest => {
  assert.ok(fs.existsSync(MANIFEST_PATH), `permission-manifest.json 不存在：${MANIFEST_PATH}（运行 pnpm exec tsx vite-plugin-permission-collect.ts 产出）`)
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as Manifest
}

test('① 结构完整且 pages 非空', () => {
  const m = loadManifest()
  assert.ok(Array.isArray(m.pages), 'pages 必须为数组')
  assert.ok(Array.isArray(m.sections), 'sections 必须为数组')
  assert.ok(Array.isArray(m.actions), 'actions 必须为数组')
  assert.ok(m.pages!.length > 0, 'pages 为空——Vite 权限收集插件未产出页面码')
})

test('② 权限码格式与 module 前缀一致', () => {
  const m = loadManifest()
  const all: ManifestEntry[] = [...m.pages!, ...m.sections!, ...m.actions!]
  for (const e of all) {
    assert.ok(CODE_RE.test(e.code), `码格式非法（应为 域:动作 全小写）：${e.code}`)
    if (e.module) {
      assert.equal(e.module, e.code.split(':')[0], `module 与码前缀不一致：${e.code} module=${e.module}`)
    }
  }
})

test('③ 页面码全局唯一（撞码会静默吞页面）', () => {
  const m = loadManifest()
  const seen = new Map<string, string>()
  for (const p of m.pages!) {
    const prev = seen.get(p.code)
    assert.ok(!prev, `页面码撞车：${p.code} 同时被 ${prev} 与 ${p.path} 派生——用 routeMeta.permission 覆盖其一（先例 decoration:systempage-list）`)
    seen.set(p.code, p.path)
  }
})

test('④ 防悬空：section/action 码的域必须有 page 码', () => {
  const m = loadManifest()
  const pageModules = new Set(m.pages!.map(p => p.code.split(':')[0]))
  for (const e of [...m.sections!, ...m.actions!]) {
    const mod = e.code.split(':')[0]
    assert.ok(pageModules.has(mod), `悬空码：${e.code} 所在域 ${mod} 没有任何 page 码——配置端无法补父页面权（§2.4 依赖补齐失效）`)
  }
})
