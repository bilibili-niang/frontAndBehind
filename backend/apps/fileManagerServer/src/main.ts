import 'reflect-metadata'
import dotenv from 'dotenv'
import path from 'path'
import { setupGlobalErrorHandler, writeErrorLog } from '@behind/utils'

// 先加载环境变量！指定 file-manager-server 目录下的 .env
// 使用 process.cwd() 更可靠，确保加载正确的 .env 文件
dotenv.config({ path: path.join(process.cwd(), '.env') })

// 调试：确认环境变量是否正确加载
console.log('[DEBUG] FM_DB_NAME:', process.env.FM_DB_NAME)
console.log('[DEBUG] process.cwd():', process.cwd())

// 设置全局错误处理器，将错误日志输出到 .log 目录
setupGlobalErrorHandler({
  logDir: path.join(__dirname, '../.log'),
  filenamePrefix: 'file-manager-server-error',
  consoleOutput: true
})

import { getPortPid, isPortAvailable, killProcess, waitForPortRelease } from '@behind/utils'
import { initSequelize } from './config/sequelize'
import { ensureDatabase, initializeDatabase } from './services/databaseInit'
import { createKoaApp } from './app/koaApp'
import { WebSocketServer, WebSocket } from 'ws'
import http from 'http'
import { subscribeIndexingProgress } from './utils/indexingProgressBus'
import { subscribeNotification } from './utils/notificationBus'
import { EverythingService } from './services/everythingService'

const PORT = parseInt(process.env.PORT || '30999', 10)

// WebSocket 客户端集合
const wsClients = new Set<WsWebSocket>()

// 启动流程：
// 0) 启动 Everything（实时文件索引）
// 1) 端口检查与抢占处理
// 2) 确保数据库存在 + 创建连接池
// 3) 初始化 Sequelize ORM（建表 + 同步）
// 4) 初始化数据库数据（前缀索引 + 种子数据）
// 5) 创建并启动 Koa 应用 + WebSocket 服务器
async function startServer() {
  // 0. 启动 Everything（实时文件索引）
  console.log('[Everything] 正在启动 Everything 服务...')
  const everythingService = EverythingService.getInstance()
  try {
    await everythingService.start()
    const status = await everythingService.getIndexStatus()
    console.log(`[Everything] 启动成功，版本: ${status.version}`)
  } catch (error) {
    console.warn('[Everything] 启动失败，文件搜索功能将不可用:', error)
    // 不阻止服务器启动，但文件搜索功能将不可用
  }

  let available = await isPortAvailable(PORT)
  if (!available) {
    const pid = getPortPid(PORT)
    if (pid && killProcess(pid)) {
      console.log(`[Koa] 已终止占用端口进程 ${pid}`)
      available = await waitForPortRelease(PORT, 10000)
    }
  }

  if (!available) {
    console.error(`端口 ${PORT} 被占用，启动失败`)
    process.exit(1)
  }

  // 1. 确保数据库存在 + 创建连接池（ORM 连接前需要数据库先存在）
  await ensureDatabase()
  console.log('[DB Init] Database ensured and connection pool created')

  // 2. 初始化 Sequelize ORM（应用级 bootstrap）
  const seq = initSequelize()
  await seq.authenticate()
  console.log('[DB Init] Database authenticated successfully')
  await seq.sync()
  console.log('[DB Init] Database schema synced successfully')

  // 3. 初始化数据库数据（前缀索引 + 种子数据）
  await initializeDatabase()

  const app = createKoaApp()

  // 创建 HTTP 服务器
  const server = http.createServer(app.callback())

  // 创建 WebSocket 服务器，与 HTTP 服务器共享端口
  // 监听 /ws/indexing-progress 路径，与前端保持一致
  const wss = new WebSocketServer({ noServer: true })

  // 处理 WebSocket upgrade 请求
  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '', `http://${request.headers.host}`).pathname

    // 支持 /ws/indexing-progress 和 /ws/notifications 两个路径，复用同一 WebSocket 服务器
    if (pathname === '/ws/indexing-progress' || pathname === '/ws/notifications') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request)
      })
    } else {
      socket.destroy()
    }
  })

  wss.on('connection', (ws: WebSocket) => {
    console.log('[WebSocket] 客户端连接')
    wsClients.add(ws)

    ws.on('close', () => {
      console.log('[WebSocket] 客户端断开')
      wsClients.delete(ws)
    })

    ws.on('error', (err: Error) => {
      console.error('[WebSocket] 错误:', err.message)
      wsClients.delete(ws)
    })
  })

  // 监听索引进度事件，广播给所有 WebSocket 客户端
  subscribeIndexingProgress((payload: any) => {
    const message = JSON.stringify({ type: 'indexing-progress', data: payload })
    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message)
      }
    }
  })

  // 监听通知未读数变更事件，广播给所有 WebSocket 客户端
  subscribeNotification((payload) => {
    const message = JSON.stringify({ type: 'notification', unreadCount: payload.unreadCount })
    for (const client of wsClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message)
      }
    }
  })

  server.listen(PORT, () => {
    console.log(`[Koa] file-manager-server started on http://localhost:${PORT}`)
    console.log(`[Koa] Swagger UI: http://localhost:${PORT}/docs`)
    console.log(`[Koa] Swagger JSON: http://localhost:${PORT}/swagger-json`)
    console.log(`[WebSocket] WebSocket server on ws://localhost:${PORT}/ws/indexing-progress`)
  })
}

startServer().catch((error) => {
  // 手动写入错误日志到文件
  writeErrorLog(error, {
    logDir: path.join(__dirname, '../.log'),
    filenamePrefix: 'file-manager-server-error',
    consoleOutput: true
  })
  console.error('[Koa] 启动失败:', error)
  process.exit(1)
})
