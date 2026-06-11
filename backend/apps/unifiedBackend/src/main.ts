import 'reflect-metadata'
import dotenv from 'dotenv'
import path from 'path'
import { getPortPid, isPortAvailable, killProcess, waitForPortRelease } from '@behind/utils'
import { createUnifiedApp } from './app'

dotenv.config({ path: path.join(__dirname, '../.env') })

const PORT = parseInt(process.env.PORT || '30888', 10)

async function startServer() {
  // 端口检查与抢占处理
  let available = await isPortAvailable(PORT)
  if (!available) {
    const pid = getPortPid(PORT)
    if (pid && killProcess(pid)) {
      console.log(`[Unified Backend] 已终止占用端口进程 ${pid}`)
      available = await waitForPortRelease(PORT, 10000)
    }
  }

  if (!available) {
    console.error(`端口 ${PORT} 被占用，启动失败`)
    process.exit(1)
  }

  const app = createUnifiedApp()
  
  app.listen(PORT, () => {
    console.log(`[Unified Backend] Server started on http://localhost:${PORT}`)
    console.log(`[Unified Backend] Environment: ${process.env.NODE_ENV || 'development'}`)
  })
}

startServer().catch((error) => {
  console.error('[Unified Backend] Failed to start server:', error)
  process.exit(1)
})
