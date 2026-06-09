import 'reflect-metadata'
import path from 'path'

// Worker 进程需要在启动时初始化 Sequelize
// 因为主进程 fork 后，子进程不会继承数据库连接
import { initSequelize } from '../config/sequelize'
import { FileIndexer } from '../services/fileIndexer'

type WorkerCommand =
  | { type: 'start'; paths: string[] }
  | { type: 'stop' }

let indexer: FileIndexer | null = null

// 初始化数据库连接
async function initDatabase() {
  try {
    console.log('[Worker] 开始初始化数据库...')
    const seq = initSequelize()
    await seq.authenticate()
    console.log('[Worker] 数据库连接成功')
    return true
  } catch (error) {
    console.error('[Worker] 数据库初始化失败:', error)
    return false
  }
}

function send(payload: unknown) {
  if (typeof process.send === 'function') {
    process.send(payload)
  }
}

// 等待数据库初始化后再处理消息
let dbInitialized = false

process.on('message', async (msg: WorkerCommand) => {
  if (!msg || typeof msg !== 'object') return

  // 初始化完成后才能处理 start 命令
  if (msg.type === 'stop') {
    if (indexer) {
      indexer.stopIndexing()
    }
    return
  }

  if (msg.type === 'start') {
    // 如果数据库还没初始化，先初始化
    if (!dbInitialized) {
      const success = await initDatabase()
      if (!success) {
        send({
          type: 'error',
          message: '数据库初始化失败',
          isIndexing: false
        })
        process.exit(1)
        return
      }
      dbInitialized = true
    }

    const paths = Array.isArray(msg.paths) ? msg.paths : []

    try {
      indexer = new FileIndexer()
      await indexer.startIndexing(paths, {
        excludeNodeModules: true,
        onProgress: (progress) => {
          send({ type: 'progress', ...progress, isIndexing: true })
        }
      })

      const finalProgress = indexer.getProgress()
      send({ type: 'complete', ...finalProgress, isIndexing: false })
      process.exit(0)
    } catch (error) {
      const finalProgress = indexer?.getProgress() || {
        isIndexing: false,
        progress: 0,
        currentPath: '',
        currentFile: 0,
        totalFiles: 0
      }
      send({
        type: 'error',
        ...finalProgress,
        isIndexing: false,
        message: error instanceof Error ? error.message : String(error)
      })
      process.exit(1)
    }
  }
})
