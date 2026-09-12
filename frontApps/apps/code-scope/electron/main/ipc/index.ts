/**
 * IPC 通道注册（阶段 0 仅健康检查；新增通道必须回登 F4 §4.2 白名单表）。
 * 命名约定：`<域>:<动作>`（与需求说明书 §6 引擎契约一致）。
 */
import { app, ipcMain } from 'electron'

export function registerIpc(): void {
  ipcMain.handle('cs:ping', () => ({
    pong: true,
    version: app.getVersion(),
  }))
}
