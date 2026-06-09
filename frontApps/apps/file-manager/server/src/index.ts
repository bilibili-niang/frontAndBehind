import express from 'express';
import cors from 'cors';
import { initializeDatabase } from './services/databaseInit';
import { FileService } from './services/fileService';
import net from 'net';
import os from 'os';
import { execSync } from 'child_process';
import { getAvailableDrives } from './utils/drives';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { subscribeIndexingProgress } from './utils/indexingProgressBus';

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

/**
 * 检查端口是否可用
 * @param port - 端口号
 * @returns 是否可用
 */
function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => {
      resolve(false);
    });
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    server.listen(port);
  });
}

/**
 * 获取占用端口的进程 PID
 * @param port - 端口号
 * @returns PID 或 null
 */
function getPortPid(port: number): number | null {
  try {
    const output = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, { encoding: 'utf8' });
    const lines = output.trim().split('\n');
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 5) {
        const pid = parseInt(parts[4], 10);
        if (!isNaN(pid)) {
          return pid;
        }
      }
    }
  } catch (error) {
    // 命令执行失败，可能没有进程占用
  }
  return null;
}

/**
 * 杀掉指定 PID 的进程
 * @param pid - 进程 PID
 */
function killProcess(pid: number): boolean {
  try {
    execSync(`taskkill /F /PID ${pid}`);
    console.log(`[服务] 已终止占用端口的进程 ${pid}`);
    return true;
  } catch (error) {
    console.error(`[服务] 终止进程 ${pid} 失败:`, error);
    return false;
  }
}

/**
 * 等待端口释放
 * @param port - 端口号
 * @param maxWaitMs - 最大等待时间（毫秒）
 */
async function waitForPortRelease(port: number, maxWaitMs: number = 5000): Promise<boolean> {
  const startTime = Date.now();
  while (Date.now() - startTime < maxWaitMs) {
    const available = await isPortAvailable(port);
    if (available) {
      return true;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
  // 轮询类接口默认不打印，避免开发期日志刷屏
  if (req.method === 'GET' && req.url.startsWith('/api/notifications/unread-count')) {
    next();
    return;
  }
  console.log(`[请求日志] ${new Date().toLocaleString()} ${req.method} ${req.url}`);
  next();
});

// Routes

/**
 * 获取本机 IPv4 地址
 * @returns IPv4 地址
 */
function getLocalIpAddress(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const iface = interfaces[name];
    if (iface) {
      for (const info of iface) {
        // 获取 IPv4 且不是内部地址
        if (info.family === 'IPv4' && !info.internal) {
          return info.address;
        }
      }
    }
  }
  return 'localhost';
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    ip: getLocalIpAddress()
  });
});

// 获取文件共享访问地址
app.get('/api/file-share/access-info', (req, res) => {
  const ip = getLocalIpAddress();
  res.json({
    success: true,
    ip,
    port: PORT
  });
});

// Mock middleware - 处理动态模拟路由(放在其他路由之后)

async function setupRoutes() {
  const [
    { fileRouter },
    { configRouter },
    { fileShareRouter },
    { devErrorLogRouter },
    { favoritesRouter },
    { recentRouter },
    notificationsRouter,
    mockModule,
    { photoRouter }
  ] = await Promise.all([
    import('./routes/files'),
    import('./routes/config'),
    import('./routes/fileShare'),
    import('./routes/devErrorLog'),
    import('./routes/favorites'),
    import('./routes/recent'),
    import('./routes/notifications'),
    import('./routes/mock'),
    import('./routes/photos')
  ]);

  await mockModule.initMockRoutes();

  app.use('/api/files', fileRouter);
  app.use('/api/config', configRouter);
  app.use('/api/file-share', fileShareRouter);
  app.use('/api/favorites', favoritesRouter);
  app.use('/api/recent', recentRouter);
  app.use('/api/notifications', notificationsRouter.default);
  app.use('/api/mock', mockModule.default);
  app.use('/api/photos', photoRouter);
  app.use(devErrorLogRouter);
  app.use(mockModule.mockMiddleware);
}

// Initialize database and start server
async function startServer() {
  try {
    // 检查端口是否可用
    let available = await isPortAvailable(PORT);

    // 如果端口被占用，尝试杀掉占用进程
    if (!available) {
      console.log(`[服务] 端口 ${PORT} 被占用, 尝试终止进程...`);

      const pid = getPortPid(PORT);
      if (pid) {
        console.log(`[服务] 发现进程 ${pid} 占用端口 ${PORT}`);
        const killed = killProcess(pid);

        if (killed) {
          // 等待端口释放
          console.log(`[服务] 等待端口 ${PORT} 释放...`);
          const released = await waitForPortRelease(PORT, 10000);

          if (released) {
            console.log(`[服务] 端口 ${PORT} 已释放`);
            available = true;
          } else {
            console.error(`[服务] 终止进程后端口 ${PORT} 仍被占用`);
          }
        }
      } else {
        console.error(`[服务] 未找到占用端口 ${PORT} 的进程`);
      }

      // 如果端口仍然不可用，退出
      if (!available) {
        console.error(`错误: 端口 ${PORT} 仍被占用`);
        console.error('请手动停止进程或更换端口:');
        console.error(`  set PORT=3001 && pnpm dev:server`);
        process.exit(1);
      }
    }

    // 初始化数据库
    await initializeDatabase();

    // 初始化模拟路由缓存
    await setupRoutes();

    // 启动 HTTP + WebSocket 服务器
    const server = createServer(app);
    const wss = new WebSocketServer({ server, path: '/ws/indexing-progress' });
    const unsubscribe = subscribeIndexingProgress((payload) => {
      const text = JSON.stringify(payload);
      wss.clients.forEach((client: any) => {
        if (client.readyState === 1) {
          client.send(text);
        }
      });
    });

    wss.on('connection', async (socket: any) => {
      try {
        const snapshot = await fileService.getIndexingProgress();
        socket.send(JSON.stringify({
          isIndexing: Boolean(snapshot?.isIndexing),
          progress: Number(snapshot?.progress) || 0,
          currentPath: String(snapshot?.currentPath || ''),
          currentFile: Number(snapshot?.currentFile) || 0,
          totalFiles: Number(snapshot?.totalFiles) || 0,
          event: 'progress',
          timestamp: Date.now()
        }));
      } catch {
        // ignore snapshot push errors
      }
    });

    wss.on('close', () => {
      unsubscribe();
    });

    server.listen(PORT);
    console.log(`[服务] 后端服务已启动, 端口: ${PORT}`);
  } catch (error) {
    console.error('启动服务失败:', error);
    process.exit(1);
  }
}

startServer();
