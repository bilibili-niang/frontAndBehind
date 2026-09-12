/**
 * CodeScope 主进程入口（阶段 0：空窗口壳；调度/worker 自阶段 2 起接入）。
 * 职责边界（界面规范 §1）：目录对话框、worker 调度、IPC 转发、菜单——禁止 UI 逻辑。
 */
import { app, BrowserWindow } from 'electron'
import * as path from 'node:path'
import { registerIpc } from './ipc'

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'CodeScope',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      // F4 安全基线：渲染层零 Node；IPC 走白名单（F4 §4.2）
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  if (DEV_SERVER_URL) {
    void win.loadURL(DEV_SERVER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/index.html'))
  }

  win.once('ready-to-show', () => {
    win.show()
    // 自测锚点：阶段 0 DoD 空窗口验证读这行日志
    console.log('[codeScope] window ready')
  })
}

app.whenReady().then(() => {
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
