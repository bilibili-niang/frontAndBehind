const { app, BrowserWindow, ipcMain, shell, clipboard } = require('electron')
const path = require('path')
const http = require('http')
const { spawn } = require('child_process')

function isBrokenPipeError(error) {
  return Boolean(error && (error.code === 'EPIPE' || String(error.message || '').includes('EPIPE')))
}

// 避免日志输出管道断开导致主进程崩溃（常见于父进程退出后）。
process.stdout?.on?.('error', error => {
  if (!isBrokenPipeError(error)) {
    throw error
  }
})

process.stderr?.on?.('error', error => {
  if (!isBrokenPipeError(error)) {
    throw error
  }
})

process.on('uncaughtException', error => {
  if (isBrokenPipeError(error)) {
    return
  }
  // 不再 re-throw，避免主进程崩溃导致闪退
  console.error('[uncaughtException]', error)
})

process.on('unhandledRejection', reason => {
  console.error('[unhandledRejection]', reason)
})

// ==================== 剪贴板监听 ====================
let clipboardWatcher = null
let lastClipboardText = ''
let lastClipboardImage = null
let lastClipboardFiles = ''
let lastForegroundWindow = 'Unknown'

/**
 * 同步获取当前前台窗口标题（Windows）
 */
function getForegroundWindowTitleSync() {
  try {
    const { execSync } = require('child_process')
    const output = execSync(
      'powershell -NoProfile -Command "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; (Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Where-Object { $_.MainWindowTitle -ne \'\' } | Sort-Object -Property LastActiveTime -Descending | Select-Object -First 1).MainWindowTitle"',
      { encoding: 'utf8', timeout: 2000 }
    ).trim()
    return output || 'Unknown'
  } catch (_error) {
    return 'Unknown'
  }
}

/**
 * 读取剪贴板中的文件列表（Windows）
 */
function readClipboardFiles() {
  try {
    const formats = clipboard.availableFormats()
    if (!formats.includes('FileNameW')) {
      return null
    }

    const buffer = clipboard.readBuffer('FileNameW')
    if (!buffer || buffer.length === 0) {
      return null
    }

    const files = []
    let pos = 0
    while (pos < buffer.length - 1) {
      let end = pos
      while (end < buffer.length && buffer[end] !== 0) {
        end++
      }
      if (end > pos) {
        const filePath = buffer.slice(pos, end).toString('ucs2').replace(/\\/g, '/')
        if (filePath) {
          files.push(filePath)
        }
      }
      pos = end + 1
    }

    return files.length > 0 ? files.join('\n') : null
  } catch (error) {
    console.error('Read clipboard files error:', error)
    return null
  }
}

/**
 * 启动剪贴板监听
 */
function startClipboardWatcher() {
  if (clipboardWatcher) return

  lastClipboardText = clipboard.readText()
  lastClipboardImage = clipboard.readImage().toDataURL()
  lastClipboardFiles = readClipboardFiles() || ''
  lastForegroundWindow = ''

  clipboardWatcher = setInterval(() => {
    try {
      const currentText = clipboard.readText()
      const currentImage = clipboard.readImage()
      const currentFiles = readClipboardFiles()

      let newContent = null
      let contentType = null

      if (currentFiles && currentFiles !== lastClipboardFiles) {
        newContent = currentFiles
        contentType = 'files'
        lastClipboardFiles = currentFiles
        lastForegroundWindow = getForegroundWindowTitleSync()
      } else if (currentText !== lastClipboardText) {
        newContent = currentText
        contentType = 'text'
        lastClipboardText = currentText
        lastForegroundWindow = getForegroundWindowTitleSync()
      } else if (!currentImage.isEmpty()) {
        const currentImageData = currentImage.toDataURL()
        if (currentImageData !== lastClipboardImage) {
          newContent = currentImageData
          contentType = 'image'
          lastClipboardImage = currentImageData
          lastForegroundWindow = getForegroundWindowTitleSync()
        }
      }

      if (newContent && mainWindow) {
        mainWindow.webContents.send('clipboard-change', {
          content: newContent,
          type: contentType,
          sourceApp: lastForegroundWindow || 'Unknown',
          timestamp: Date.now()
        })
      }
    } catch (_error) {
      // Silent fail for clipboard errors
    }
  }, 1000)
}

/**
 * 停止剪贴板监听
 */
function stopClipboardWatcher() {
  if (clipboardWatcher) {
    clearInterval(clipboardWatcher)
    clipboardWatcher = null
  }
}

let mainWindow = null
let backendProcess = null
let backendReadyLogged = false
let backendStartingPromise = null

const API_HOST = 'localhost'
const API_PORT = 30999
const SHOULD_AUTO_OPEN_DEVTOOLS =
  process.env.FILE_MANAGER_OPEN_DEVTOOLS === 'false' ? false : true

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: API_HOST,
        port: API_PORT,
        ...options
      },
      res => {
        let data = ''
        res.on('data', chunk => {
          data += chunk
        })
        res.on('end', () => {
          try {
            resolve(JSON.parse(data))
          } catch (_error) {
            resolve(data)
          }
        })
      }
    )

    req.on('error', error => {
      reject(error)
    })

    if (postData) {
      req.write(JSON.stringify(postData))
    }
    req.end()
  })
}

async function ensureBackendReady() {
  try {
    await checkBackendReady(1200)
    return
  } catch (_error) {
    // continue to spawn backend
  }

  if (!backendStartingPromise) {
    backendStartingPromise = startBackend().finally(() => {
      backendStartingPromise = null
    })
  }

  await backendStartingPromise
}

async function makeRequestWithRetry(options, postData = null) {
  try {
    return await makeRequest(options, postData)
  } catch (error) {
    if (error && error.code === 'ECONNREFUSED') {
      await ensureBackendReady()
      return makeRequest(options, postData)
    }
    throw error
  }
}

function checkBackendReady(timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now()

    const check = () => {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error('Backend service startup timeout'))
        return
      }

      const req = http.request(
        {
          hostname: API_HOST,
          port: API_PORT,
          path: '/api/health',
          method: 'GET',
          timeout: 2000
        },
        res => {
          if (res.statusCode === 200) {
            if (!backendReadyLogged) {
              backendReadyLogged = true
            }
            resolve(true)
          } else {
            setTimeout(check, 500)
          }
        }
      )

      req.on('error', () => {
        setTimeout(check, 500)
      })

      req.on('timeout', () => {
        req.destroy()
        setTimeout(check, 500)
      })

      req.end()
    }

    check()
  })
}

/**
 * 根据当前目录结构解析 server 目录。
 * 当前主进程运行在 src/electron，因此开发环境需要回退两级到应用根目录。
 */
function resolveServerDir() {
  if (!app.isPackaged) {
    return path.join(__dirname, '../../server')
  }

  return path.join(process.resourcesPath, 'server')
}

function startBackend() {
  return new Promise((resolve, reject) => {
    const isDev = !app.isPackaged
    const fs = require('fs')
    const serverDir = resolveServerDir()
    const distPath = path.join(serverDir, 'dist', 'index.js')

    console.log('Starting backend server...')
    console.log('Environment:', isDev ? 'development' : 'production')
    console.log('Server directory:', serverDir)

    if (!isDev && !fs.existsSync(distPath)) {
      console.warn('Backend server not bundled. App will run without backend.')
      console.warn('Expected server at:', distPath)
      reject(new Error('Backend server not found'))
      return
    }

    if (!isDev && fs.existsSync(distPath)) {
      console.log('Command: node dist/index.js')
      backendProcess = spawn('node', [distPath], {
        cwd: serverDir,
        stdio: 'pipe',
        windowsHide: true
      })
    } else {
      console.log('Command: pnpm dev:quiet')
      backendProcess = spawn('pnpm', ['dev:quiet'], {
        cwd: serverDir,
        stdio: 'pipe',
        shell: true,
        windowsHide: true
      })
    }

    if (!backendProcess) {
      reject(new Error('Failed to create backend process'))
      return
    }

    backendProcess.stdout.on('data', data => {
      const output = data.toString().trim()
      if (output) {
        console.log('[Backend]', output)
      }
    })

    backendProcess.stderr.on('data', data => {
      const output = data.toString().trim()
      if (output) {
        console.error('[Backend Error]', output)
      }
    })

    backendProcess.on('error', error => {
      console.error('Failed to start backend:', error)
      reject(error)
    })

    backendProcess.on('exit', code => {
      if (code !== 0 && code !== null) {
        console.error(`Backend server exited with code ${code}`)
      }
    })

    checkBackendReady()
      .then(() => {
        console.log('Backend server started successfully')
        resolve()
      })
      .catch(reject)
  })
}

function stopBackend() {
  if (backendProcess) {
    console.log('Stopping backend server...')
    backendProcess.kill()
    backendProcess = null
  }
}

async function getWindowState() {
  try {
    const result = await makeRequestWithRetry({
      path: '/api/config/window-state',
      method: 'GET'
    })
    if (result && result.success) {
      return result.state
    }
  } catch (error) {
    console.error('Failed to get window state:', error)
  }
  return null
}

async function saveWindowState(state) {
  try {
    await makeRequestWithRetry(
      {
        path: '/api/config/window-state',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      },
      state
    )
  } catch (error) {
    console.error('Failed to save window state:', error)
  }
}

async function createWindow() {
  const savedState = await getWindowState()

  const windowOptions = {
    width: 1200,
    height: 800,
    frame: false,
    thickFrame: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true
    }
  }

  if (savedState) {
    windowOptions.width = savedState.width || 1200
    windowOptions.height = savedState.height || 800
    windowOptions.x = savedState.x
    windowOptions.y = savedState.y
  }

  mainWindow = new BrowserWindow(windowOptions)

  if (savedState) {
    if (savedState.is_fullscreen) {
      mainWindow.setFullScreen(true)
    } else if (savedState.is_maximized) {
      mainWindow.maximize()
    }
  }

  if (!app.isPackaged) {
    await mainWindow.loadURL('http://localhost:5174')
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'))
  }

  if (SHOULD_AUTO_OPEN_DEVTOOLS) {
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  }

  const saveCurrentState = async () => {
    const bounds = mainWindow.getBounds()
    const state = {
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      is_maximized: mainWindow.isMaximized(),
      is_fullscreen: mainWindow.isFullScreen()
    }
    await saveWindowState(state)
  }

  mainWindow.on('resize', saveCurrentState)
  mainWindow.on('move', saveCurrentState)
  mainWindow.on('maximize', saveCurrentState)
  mainWindow.on('unmaximize', saveCurrentState)
  mainWindow.on('enter-full-screen', saveCurrentState)
  mainWindow.on('leave-full-screen', saveCurrentState)

  mainWindow.on('closed', () => {
    mainWindow = null
    stopClipboardWatcher()
  })

  startClipboardWatcher()

  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key === 'I'))) {
      if (mainWindow?.webContents.isDevToolsOpened()) {
        mainWindow.webContents.closeDevTools()
      } else {
        mainWindow.webContents.openDevTools({ mode: 'detach' })
      }
    }
  })
}

app.whenReady().then(async () => {
  try {
    await checkBackendReady(1500)
    console.log('Backend service is ready')
  } catch (_error) {
    try {
      await startBackend()
    } catch (error) {
      console.error('Failed to start backend:', error)
    }
  }

  await createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  stopBackend()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  stopBackend()
})

ipcMain.handle('get-app-version', () => app.getVersion())

ipcMain.handle('load-config', async () => {
  try {
    console.log('[Electron] load-config: calling backend API...')
    const result = await makeRequestWithRetry({ path: '/api/config', method: 'GET' })
    console.log('[Electron] load-config: result:', result)
    return result
  } catch (error) {
    console.error('[Electron] Load config error:', error)
    return null
  }
})

ipcMain.handle('save-config', async (_event, config) => {
  try {
    console.log('[Electron] save-config: config:', config)
    const result = await makeRequest(
      {
        path: '/api/config',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      config
    )
    console.log('[Electron] save-config: result:', result)
    return result
  } catch (error) {
    console.error('[Electron] Save config error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('test-database-connection', async (_event, config) => {
  try {
    return await makeRequest(
      {
        path: '/api/config/test-db',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      config
    )
  } catch (error) {
    console.error('Test DB connection error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('start-index', async (_event, drives) => {
  try {
    return await makeRequest(
      {
        path: '/api/files/index/start',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { drives }
    )
  } catch (error) {
    console.error('Start index error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('stop-index', async () => {
  try {
    return await makeRequest({
      path: '/api/files/index/stop',
      method: 'POST'
    })
  } catch (error) {
    console.error('Stop index error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('get-indexing-progress', async () => {
  try {
    return await makeRequest({ path: '/api/files/index/progress', method: 'GET' })
  } catch (error) {
    console.error('Get progress error:', error)
    return { isIndexing: false, progress: 0 }
  }
})

ipcMain.handle('get-index-status', async () => {
  try {
    return await makeRequest({ path: '/api/files/index/status', method: 'GET' })
  } catch (error) {
    console.error('Get index status error:', error)
    return { isRunning: false, isReady: false, version: '' }
  }
})

ipcMain.handle('search-files', async (_event, query, page, pageSize, options) => {
  try {
    const params = new URLSearchParams({
      query,
      page: String(page),
      pageSize: String(pageSize),
      ...(options || {})
    })
    return await makeRequest({ path: `/api/files/search?${params.toString()}`, method: 'GET' })
  } catch (error) {
    console.error('Search files error:', error)
    return { files: [], total: 0 }
  }
})

ipcMain.handle('search-file-content', async (_event, keyword, page, pageSize) => {
  try {
    const params = new URLSearchParams({
      keyword,
      page: String(page),
      pageSize: String(pageSize)
    })
    return await makeRequest({ path: `/api/files/search-content?${params.toString()}`, method: 'GET' })
  } catch (error) {
    console.error('Search content error:', error)
    return { files: [], total: 0 }
  }
})

ipcMain.handle('get-files-by-category', async (_event, category, page, pageSize) => {
  try {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    return await makeRequest({ path: `/api/files/category/${encodeURIComponent(category)}?${params.toString()}`, method: 'GET' })
  } catch (error) {
    console.error('Get files by category error:', error)
    return { files: [], total: 0 }
  }
})

ipcMain.handle('get-file-counts', async () => {
  try {
    return await makeRequest({ path: '/api/files/counts', method: 'GET' })
  } catch (error) {
    console.error('Get file counts error:', error)
    return {}
  }
})

ipcMain.handle('open-file', async (_event, filePath) => {
  try {
    await shell.openPath(filePath)
    return { success: true }
  } catch (error) {
    console.error('Open file error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('show-item-in-folder', async (_event, filePath) => {
  try {
    await shell.showItemInFolder(filePath)
    return { success: true }
  } catch (error) {
    console.error('Show item in folder error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('delete-file', async (_event, filePath) => {
  try {
    return await makeRequest(
      {
        path: '/api/files/delete',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { filePath }
    )
  } catch (error) {
    console.error('Delete file error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('get-directory-suggestions', async (_event, keyword, limit) => {
  try {
    const params = new URLSearchParams({ keyword: keyword || '', limit: String(limit || 100) })
    return await makeRequest({ path: `/api/files/directories?${params.toString()}`, method: 'GET' })
  } catch (error) {
    console.error('Get directory suggestions error:', error)
    return { success: false, directories: [] }
  }
})

ipcMain.handle('calculate-hash', async (_event, filePath) => {
  try {
    return await makeRequest(
      {
        path: '/api/files/hash',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { filePath }
    )
  } catch (error) {
    console.error('Calculate hash error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('get-exclude-rules', async () => {
  try {
    return await makeRequest({ path: '/api/config/exclude-rules', method: 'GET' })
  } catch (error) {
    console.error('Get exclude rules error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('add-exclude-rule', async (_event, rule) => {
  try {
    return await makeRequest(
      {
        path: '/api/config/exclude-rules',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      rule
    )
  } catch (error) {
    console.error('Add exclude rule error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('update-exclude-rule', async (_event, id, updates) => {
  try {
    return await makeRequest(
      {
        path: `/api/config/exclude-rules/${id}`,
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' }
      },
      updates
    )
  } catch (error) {
    console.error('Update exclude rule error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('delete-exclude-rule', async (_event, id) => {
  try {
    return await makeRequest({ path: `/api/config/exclude-rules/${id}`, method: 'DELETE' })
  } catch (error) {
    console.error('Delete exclude rule error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('window-minimize', () => {
  if (mainWindow) mainWindow.minimize()
})

ipcMain.handle('window-maximize', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  }
})

ipcMain.handle('window-close', () => {
  if (mainWindow) mainWindow.close()
})

ipcMain.handle('window-is-maximized', () => (mainWindow ? mainWindow.isMaximized() : false))

ipcMain.handle('get-content-index-stats', async () => {
  try {
    return await makeRequest({ path: '/api/files/content-stats', method: 'GET' })
  } catch (error) {
    console.error('Get content index stats error:', error)
    return { totalFiles: 0, indexedFiles: 0 }
  }
})

ipcMain.handle('get-search-history', async (_event, limit = 20, type) => {
  try {
    const params = new URLSearchParams({ limit: String(limit) })
    if (type && type.trim() !== '') {
      params.append('type', type.trim())
    }
    return await makeRequest({ path: `/api/config/search-history?${params.toString()}`, method: 'GET' })
  } catch (error) {
    console.error('Get search history error:', error)
    return { success: false, history: [] }
  }
})

ipcMain.handle('get-search-suggestions', async (_event, query, limit = 10) => {
  try {
    const params = new URLSearchParams({ query, limit: String(limit) })
    return await makeRequest({ path: `/api/config/search-suggestions?${params.toString()}`, method: 'GET' })
  } catch (error) {
    console.error('Get search suggestions error:', error)
    return { success: false, suggestions: [] }
  }
})

ipcMain.handle('add-search-history', async (_event, query, searchType, resultCount) => {
  try {
    return await makeRequest(
      {
        path: '/api/config/search-history',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { query, search_type: searchType, result_count: resultCount }
    )
  } catch (error) {
    console.error('Add search history error:', error)
    return { success: false }
  }
})

ipcMain.handle('clear-search-history', async () => {
  try {
    return await makeRequest({ path: '/api/config/search-history', method: 'DELETE' })
  } catch (error) {
    console.error('Clear search history error:', error)
    return { success: false }
  }
})

ipcMain.handle('delete-search-history', async (_event, id) => {
  try {
    return await makeRequest({ path: `/api/config/search-history/${id}`, method: 'DELETE' })
  } catch (error) {
    console.error('Delete search history error:', error)
    return { success: false }
  }
})

ipcMain.handle('parse-docx', async (_event, filePath) => {
  try {
    return await makeRequest({ path: `/api/files/parse-docx?path=${encodeURIComponent(filePath)}`, method: 'GET' })
  } catch (error) {
    console.error('Parse docx error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('read-file', async (_event, filePath) => {
  try {
    return await makeRequest({ path: `/api/files/content?path=${encodeURIComponent(filePath)}`, method: 'GET' })
  } catch (error) {
    console.error('Read file error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('save-file', async (_event, filePath, content) => {
  try {
    return await makeRequest(
      {
        path: '/api/files/save',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      },
      { path: filePath, content }
    )
  } catch (error) {
    console.error('Save file error:', error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})

ipcMain.handle('add-debug-log', async (_event, component, message, data) => {
  console.log(`[Debug] ${component}: ${message}`, data)
  return { success: true }
})

ipcMain.handle('write-clipboard-text', (_event, text) => {
  try {
    clipboard.writeText(text)
    lastClipboardText = text
    return { success: true }
  } catch (error) {
    console.error('Write clipboard error:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('scan-ports', async (_event, ports) => {
  try {
    const { execSync } = require('child_process')
    const result = []

    for (const port of ports) {
      try {
        const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8', timeout: 5000 })
        const lines = output.trim().split('\n')

        for (const line of lines) {
          const parts = line.trim().split(/\s+/)
          if (parts.length >= 5) {
            const localAddress = parts[1]
            const state = parts[3] || 'UNKNOWN'
            const pid = parseInt(parts[4], 10)

            if (!isNaN(pid) && pid > 0) {
              let processName = ''
              try {
                const taskOutput = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: 'utf8', timeout: 3000 })
                const match = taskOutput.match(/"([^"]+)"/)
                if (match) {
                  processName = match[1]
                }
              } catch (_error) {
                processName = 'Unknown'
              }

              const protocol =
                localAddress.includes(':') && localAddress.split(':')[0].toLowerCase() === 'tcp' ? 'TCP' : 'UDP'

              result.push({
                port,
                pid,
                processName: processName || 'Unknown',
                protocol,
                state
              })
            }
          }
        }
      } catch (_error) {
        // port not in use
      }
    }

    return { success: true, ports: result }
  } catch (error) {
    console.error('Scan ports error:', error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle('kill-process', async (_event, pid) => {
  try {
    const { execSync } = require('child_process')
    execSync(`taskkill /PID ${pid} /F`, { encoding: 'utf8', timeout: 5000 })
    return { success: true }
  } catch (error) {
    console.error('Kill process error:', error)
    return { success: false, error: error.message }
  }
})
