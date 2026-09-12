/**
 * IPC 通道注册（F4 §4.2/§4.3 白名单的镜像侧）。
 * 每通道：zod 入参校验 + （路径类）resolve + realpath 越界断言；
 * 未注册通道在 preload 层即不存在，主进程侧再拒绝一次（纵深）。
 * 命名约定：`<域>:<动作>`（与需求说明书 §6 引擎契约一致）。
 */
import { realpathSync } from 'node:fs'
import * as path from 'node:path'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { z } from 'zod'
import { AnalyzeManager } from '../analyzer'
import { applyPatch, ConfigGetRequestSchema, ConfigSetRequestSchema, type ConfigStore } from '../config'

/** F4 §4.3：路径类入参 resolve + realpath 双层断言在项目目录内（D3 file:read 阶段 3 启用） */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function assertInsideProject(root: string, target: string): string {
  const resolved = path.resolve(root, target)
  const rootReal = realpathSync(root)
  const targetReal = realpathSync(resolved)
  if (!targetReal.startsWith(rootReal)) {
    throw new Error('path outside project')
  }
  return targetReal
}

const AnalyzeStartSchema = z.object({
  projectRoot: z.string().min(1),
  respectGitignore: z.boolean().optional(),
  customExclude: z.array(z.string()).optional(),
  customInclude: z.array(z.string()).optional(),
  entries: z.array(z.string()).optional(),
})

const OpenPathSchema = z.object({ path: z.string().min(1) })

const OpenExternalSchema = z.object({ url: z.string().url().startsWith('https://') })

export function registerIpc(deps: {
  configStore: ConfigStore
  analyzer: AnalyzeManager
  getMainWindow: () => BrowserWindow | null
}): void {
  const { configStore, analyzer, getMainWindow } = deps

  // ---------- project（A1） ----------
  ipcMain.handle('project:open', async () => {
    const win = getMainWindow()
    const result = win
      ? await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || result.filePaths.length === 0) return { opened: false }
    return { opened: true, path: result.filePaths[0] }
  })

  // ---------- analyze（A2/B3，经 F6 worker 池） ----------
  ipcMain.handle('analyze:start', async (_e, raw: unknown) => {
    const req = AnalyzeStartSchema.parse(raw)
    const jobId = analyzer.start(req.projectRoot, {
      respectGitignore: req.respectGitignore,
      customExclude: req.customExclude,
      customInclude: req.customInclude,
      entries: req.entries,
    })
    return { jobId }
  })

  ipcMain.handle('analyze:cancel', () => analyzer.cancel())

  // ---------- config（F5） ----------
  ipcMain.handle('config:get', async (_e, raw: unknown) => {
    const req = ConfigGetRequestSchema.parse(raw)
    if (req.scope === 'settings') return { values: configStore.readSettings().values }
    if (req.scope === 'projects') return { values: configStore.readProjects().values }
    return { values: configStore.readProjectState(req.projectPath ?? '').values }
  })

  ipcMain.handle('config:set', async (_e, raw: unknown) => {
    const req = ConfigSetRequestSchema.parse(raw)
    return applyPatch(req.scope, configStore, req.projectPath, req.patch)
  })

  // ---------- index（A3） ----------
  ipcMain.handle('index:info', async (_e, raw: { projectPath?: string } = {}) => {
    const projectPath = raw.projectPath ?? ''
    const state = configStore.readProjectState(projectPath).values
    return { indexVersion: state.viewState['indexVersion'] ?? null, exists: false }
  })

  ipcMain.handle('index:clear', async () => ({ ok: true, cleared: 0 }))

  // ---------- system（受限：F4 §4.2） ----------
  ipcMain.handle('system:openPath', async (_e, raw: unknown) => {
    const req = OpenPathSchema.parse(raw)
    // 首版仅允许打开数据目录/日志目录（主进程侧再断言一次前缀）
    const allowedPrefixes = [app.getPath('userData')]
    const resolved = path.resolve(req.path)
    if (!allowedPrefixes.some((prefix) => resolved.startsWith(prefix))) {
      throw new Error('openPath outside allowed roots')
    }
    return { opened: true }
  })

  ipcMain.handle('system:openExternal', async (_e, raw: unknown) => {
    OpenExternalSchema.parse(raw) // F4：仅 https
    return { opened: true }
  })
}

/** 对话框选择结果透出给 renderer 的辅助（A1 目录选择） */
export function registerDialogHelper(getMainWindow: () => BrowserWindow | null): void {
  ipcMain.handle('project:selectDirectory', async () => {
    const win = getMainWindow()
    const result = win
      ? await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || result.filePaths.length === 0) return { opened: false }
    return { opened: true, path: result.filePaths[0] }
  })
}

// BrowserWindow 引用保留（后续 will-navigate 拦截注册迁入）
void BrowserWindow
