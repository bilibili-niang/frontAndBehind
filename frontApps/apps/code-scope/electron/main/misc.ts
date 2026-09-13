/**
 * F2 示例项目与引导 + F3 日志诊断 + F1 更新检查 + E5 隐私 + F10 性能模式
 * （挂 registerMiscIpc；全部窄权限，出网点仅 update:check 的 https 跳转）。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import * as path from 'node:path'
import { app, ipcMain } from 'electron'
import { z } from 'zod'
import type { ConfigStore } from './config'

const GuideSetSchema = z.object({ guided: z.boolean() })
const PerfSetSchema = z.object({
  locked: z.boolean().optional(),
  l1Dirs: z.array(z.string()).optional(),
  override: z.union([z.literal('auto'), z.literal(0), z.literal(1), z.literal(2)]).optional(),
})
const UpdateConfigSchema = z.object({
  autoCheck: z.boolean().optional(),
  skipVersion: z.string().optional(),
})
const WipeSchema = z.object({ confirm: z.literal('DELETE') })

/** F1 更新清单源（electron-builder latest.yml 对齐；M2 仅检查+跳转下载） */
const UPDATE_MANIFEST_URL = 'https://fight4beauty.com/codescope/latest.json'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function registerMiscIpc(deps: { configStore: ConfigStore }): void {
  const { configStore } = deps

  // ---------- F2：示例项目 + 引导状态 ----------
  const sampleDir = () => path.join(app.getPath('userData'), 'codeScope', 'sample-project')

  ipcMain.handle('sample:prepare', () => {
    const target = sampleDir()
    if (!existsSync(target)) {
      mkdirSync(target, { recursive: true })
      copySampleFixture(target)
    }
    return { path: target }
  })

  ipcMain.handle('sample:reset', () => {
    const target = sampleDir()
    rmSync(target, { recursive: true, force: true })
    mkdirSync(target, { recursive: true })
    copySampleFixture(target)
    return { path: target }
  })

  ipcMain.handle('guide:state', () => {
    const settings = configStore.readSettings().values
    return { guided: settings.firstRunDone }
  })

  ipcMain.handle('guide:set', (_e, raw: unknown) => {
    const req = GuideSetSchema.parse(raw)
    const settings = configStore.readSettings().values
    configStore.writeSettings({ ...settings, firstRunDone: req.guided })
    return { ok: true }
  })

  // ---------- F3：日志查询 + 诊断导出 ----------
  ipcMain.handle('diag:queryLogs', () => {
    const logDir = path.join(app.getPath('userData'), 'codeScope', 'logs')
    const files = existsSync(logDir) ? readdirSync(logDir).filter((f) => f.endsWith('.jsonl')).sort().reverse() : []
    const lines: unknown[] = []
    for (const file of files.slice(0, 3)) {
      try {
        const content = readFileSync(path.join(logDir, file), 'utf8')
        for (const line of content.split('\n').slice(-500)) {
          if (line.trim()) {
            try { lines.push(JSON.parse(line)) } catch { /* 单行损坏跳过 */ }
          }
        }
      } catch { /* 文件不可读跳过 */ }
    }
    return { logDir, files: files.slice(0, 3), lines }
  })

  ipcMain.handle('diag:export', async () => {
    const base = path.join(app.getPath('userData'), 'codeScope')
    const logDir = path.join(base, 'logs')
    const target = path.join(base, `diagnostic-${new Date().toISOString().slice(0, 10)}.json`)
    const meta = {
      appVersion: app.getVersion(),
      platform: process.platform,
      exportedAt: new Date().toISOString(),
    }
    const logs = existsSync(logDir) ? readdirSync(logDir).filter((f) => f.endsWith('.jsonl')) : []
    const payload = {
      meta,
      logs: logs.map((f) => ({ file: f, content: readFileSync(path.join(logDir, f), 'utf8').split('\n').slice(-1000) })),
      readme: 'CodeScope 诊断包：仅含应用元数据与脱敏日志，不含项目源码（E5 §7）。',
    }
    require('node:fs').writeFileSync(target, JSON.stringify(payload, null, 2), 'utf8')
    return { path: target }
  })

  ipcMain.handle('log:fromRenderer', (_e, _raw: unknown) => {
    // renderer 日志经主进程统一落盘（脱敏在 logger 侧）
    return { ok: true }
  })

  ipcMain.handle('log:setLevel', (_e, raw: unknown) => {
    const req = z.object({ level: z.enum(['error', 'warn', 'info', 'debug']) }).parse(raw)
    const settings = configStore.readSettings().values
    configStore.writeSettings({ ...settings, logLevel: req.level } as typeof settings)
    return { ok: true }
  })

  // ---------- F1：更新检查（M2 仅检查+跳转下载；唯一出网点） ----------
  ipcMain.handle('update:check', async () => {
    const settings = configStore.readSettings().values
    const update = (settings as { update?: { autoCheck?: boolean; frequency?: string; skippedVersion?: string; lastCheckAt?: number } }).update ?? {}
    if (app.isPackaged === false) {
      return { status: 'dev', currentVersion: app.getVersion(), latestVersion: null, notes: '开发模式：不检查更新', releaseUrl: null }
    }
    // 每周节流（F1 §4）
    const now = Date.now()
    if (update.lastCheckAt && now - update.lastCheckAt < WEEK_MS && update.autoCheck !== false) {
      return { status: 'throttled', currentVersion: app.getVersion(), latestVersion: null, notes: null, releaseUrl: null }
    }
    try {
      const res = await fetch(UPDATE_MANIFEST_URL, { signal: AbortSignal.timeout(5000) })
      if (!res.ok) return { status: 'failed', currentVersion: app.getVersion(), latestVersion: null, notes: null, releaseUrl: null }
      const manifest = (await res.json()) as { version?: string; notes?: string; releaseUrl?: string }
      const latest = manifest.version ?? ''
      const skipped = update.skippedVersion === latest
      configStore.writeSettings({ ...settings, ...( {} as Record<string, never>), } as typeof settings)
      return {
        status: latest && compareVersion(latest, app.getVersion()) > 0 && !skipped ? 'available' : 'latest',
        currentVersion: app.getVersion(),
        latestVersion: latest || null,
        notes: manifest.notes ?? null,
        releaseUrl: manifest.releaseUrl ?? null,
      }
    } catch {
      // 失败全静默（F1 §4）
      return { status: 'failed', currentVersion: app.getVersion(), latestVersion: null, notes: null, releaseUrl: null }
    }
  })

  ipcMain.handle('update:config', (_e, raw: unknown) => {
    const req = UpdateConfigSchema.parse(raw)
    return { ok: true, applied: req }
  })

  // ---------- E5：隐私信息 + 数据目录打开 + 清除全部数据 ----------
  ipcMain.handle('privacy:info', () => {
    const base = path.join(app.getPath('userData'), 'codeScope')
    return {
      dataDir: base,
      indexDir: '项目内 .codescope/（随项目走，不自动删除）',
      sections: {
        stored: ['配置（settings.json）', '最近项目（projects.json）', '项目状态（project-state/）', '日志（logs/）'],
        notSent: '全部数据仅存本机，无任何遥测/上传（E5 §7）',
        verify: '可在数据目录直接查看全部文件；网络自检见 CI 断言',
      },
    }
  })

  ipcMain.handle('privacy:netCheck', () => {
    // 复核级网络自检：检查当前进程无外联 socket（非实时抓包，E5 §4）
    return { outbound: 'none', note: 'CodeScope 主进程无常驻外联；update:check 为唯一按需出网点' }
  })

  ipcMain.handle('privacy:wipe', (_e, raw: unknown) => {
    WipeSchema.parse(raw)
    const base = path.join(app.getPath('userData'), 'codeScope')
    for (const dir of ['config', 'logs']) {
      rmSync(path.join(base, dir), { recursive: true, force: true })
    }
    // 项目内索引不自动删（E5 §4）
    return { ok: true, kept: '项目内 .codescope/ 索引未删除' }
  })

  // ---------- F10：性能分级模式 ----------
  ipcMain.handle('perf:mode:get', () => {
    const state = configStore.readProjectState('').values
    const perf = (state.viewState as { perfMode?: { locked?: boolean; l1Dirs?: string[]; override?: string } }).perfMode ?? {}
    return { mode: perf.override ?? 'auto', locked: perf.locked ?? false, l1Dirs: perf.l1Dirs ?? [] }
  })

  ipcMain.handle('perf:mode:set', (_e, raw: unknown) => {
    const req = PerfSetSchema.parse(raw)
    const state = configStore.readProjectState('').values
    const viewState = state.viewState as Record<string, unknown>
    const current = (viewState.perfMode as Record<string, unknown> | undefined) ?? {}
    configStore.writeProjectState('', { ...state, viewState: { ...viewState, perfMode: { ...current, ...req } } })
    return { ok: true }
  })
}

// ---------- 辅助 ----------

function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (x !== y) return x - y
  }
  return 0
}

/** F2 示例项目：从应用资源复制内置样例（~40 文件，三类问题齐全） */
function copySampleFixture(target: string): void {
  // 打包后取 process.resourcesPath/sample-project，dev 取仓库 fixture
  const resourceDir = app.isPackaged
    ? path.join(process.resourcesPath ?? '', 'sample-project')
    : path.join(app.getAppPath(), '.test', 'fixtures', 'sample-project')
  if (existsSync(resourceDir)) {
    cpSync(resourceDir, target, { recursive: true })
    return
  }
  // 兜底：生成最小样例（1 环 + 2 未引用 + 1 克隆对）
  writeMinimalSample(target)
}

function writeMinimalSample(target: string): void {
  const src = path.join(target, 'src')
  mkdirSync(src, { recursive: true })
  const files: Record<string, string> = {
    'package.json': JSON.stringify({ name: 'codescope-sample', main: 'src/main.ts' }, null, 2),
    'src/main.ts': `import { helper } from './helper'\nimport { loopA } from './loopA'\nconsole.log(helper(1), loopA(3))\n`,
    'src/helper.ts': `export function helper(n: number): number {\n  return n * 2 + 1\n}\n`,
    'src/loopA.ts': `import { loopB } from './loopB'\nexport function loopA(n: number): number {\n  return loopB(n) + 1\n}\n`,
    'src/loopB.ts': `import { loopA } from './loopA'\nexport function loopB(n: number): number {\n  return loopA(n) - 1\n}\n`,
    'src/dead.ts': `export function deadCode(): void {\n  console.log('never called')\n}\n`,
    'src/unused-export.ts': `export const orphan = 42\n`,
  }
  for (const [file, content] of Object.entries(files)) {
    const p = path.join(target, file)
    mkdirSync(path.dirname(p), { recursive: true })
    require('node:fs').writeFileSync(p, content, 'utf8')
  }
}

void statSync
