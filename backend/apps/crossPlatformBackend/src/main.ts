import { addAliases } from 'module-alias'
import dotenv from 'dotenv'
import path from 'path'
import fs from 'fs'
import { execSync } from 'child_process'
import { setupGlobalErrorHandler } from '@behind/utils'

// 配置路径别名，需要在项目的入口
addAliases({
  '@': __dirname
})
import app from './app'
import '@/config/db'
import { info, error, warn } from '@/config/log4j'
import { initDatabase } from './utils/database-check'

// 根据 NODE_ENV 加载对应的环境变量文件
// 注意：编译后 __dirname 为 dist/src/，源码下为 src/；统一通过 process.cwd() 定位项目根目录
const NODE_ENV = process.env.NODE_ENV || 'development'
const envPath = path.resolve(process.cwd(), `.env.${NODE_ENV}`)

// 如果特定环境文件存在，优先加载；否则加载默认 .env
let env: any
if (fs.existsSync(envPath)) {
  env = dotenv.config({ path: envPath }).parsed
  info(`加载环境变量文件: .env.${NODE_ENV}`)
} else {
  env = dotenv.config().parsed
  info('加载默认环境变量文件: .env')
}

// 设置全局错误处理器，将错误日志输出到 .log 目录
setupGlobalErrorHandler({
  logDir: path.join(__dirname, '../.log'),
  filenamePrefix: 'koa-api-error',
  consoleOutput: true
})

// 应用启动函数
const startServer = () => {
  const port = Number(env.PORT)
  // 尝试启动服务器，端口被占用时强制杀掉占用进程并重试
  const tryListen = (retried = false) => {
    const server = app.listen(port, '0.0.0.0', () => {
      info(`Server is running at http://localhost:${port}`)
      info(`swaggerDoc is running at http://localhost:${port}/swagger-html`)
    })
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && !retried) {
        warn(`端口 ${port} 被占用，尝试强制释放...`)
        try {
          // 优先使用 fuser（Linux），回退到 lsof
          try {
            execSync(`fuser -k ${port}/tcp`, { stdio: 'ignore' })
          } catch {
            execSync(`lsof -ti tcp:${port} | xargs -r kill -9`, { stdio: 'ignore' })
          }
          info('已发送终止信号，1 秒后重试启动...')
          setTimeout(() => tryListen(true), 1000)
        } catch (killErr) {
          error('释放端口失败:', killErr)
          process.exit(1)
        }
      } else if (err.code === 'EADDRINUSE' && retried) {
        error(`端口 ${port} 仍被占用，请手动检查后重试`)
        process.exit(1)
      } else {
        error('服务器启动失败:', err)
        process.exit(1)
      }
    })
  }
  tryListen()
}

// 启动时自动进行数据库自检和初始化
async function bootstrap() {
  try {
    info('开始数据库自检和初始化...')
    await initDatabase()
    info('数据库自检和初始化完成，启动应用...')
    startServer()
  } catch (err) {
    error('数据库自检失败，应用无法启动:', err)
    process.exit(1)
  }
}

bootstrap()

export {
  env
}
