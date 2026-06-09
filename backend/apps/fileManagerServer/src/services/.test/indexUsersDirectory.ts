/**
 * @file 测试索引 C:\Users 目录
 * @description 运行完整索引流程并保存输出日志
 */
import 'reflect-metadata'
import dotenv from 'dotenv'
import path from 'path'
import fs from 'fs/promises'

// 加载环境变量
dotenv.config({ path: path.join(process.cwd(), '.env') })

// 输出文件
const outputFile = path.join(process.cwd(), 'index-users-test-output.log')

async function main() {
  console.log('开始测试索引 C:\\Users 目录...')
  console.log(`输出将保存到: ${outputFile}`)
  console.log(`工作目录: ${process.cwd()}`)

  const logs: string[] = []
  const startTime = Date.now()

  const log = (msg: string) => {
    const timestamp = new Date().toISOString()
    const line = `[${timestamp}] ${msg}`
    logs.push(line)
    console.log(line)
  }

  try {
    // 1. 初始化数据库
    log('正在初始化数据库...')
    const { initSequelize } = await import('../../config/sequelize')
    const { ensureDatabase } = await import('../../services/databaseInit')

    // 确保数据库存在
    await ensureDatabase()
    log('数据库已确保存在')

    // 初始化 Sequelize
    const seq = initSequelize()
    await seq.authenticate()
    log('Sequelize 连接成功')

    // 同步模型
    await seq.sync()
    log('Sequelize 模型同步完成')

    // 初始化数据库数据
    const { initializeDatabase } = await import('../../services/databaseInit')
    await initializeDatabase()
    log('数据库数据初始化完成')

    log('='.repeat(80))

    // 2. 创建索引器实例
    log('创建 FileIndexer 实例...')
    const { FileIndexer } = await import('../fileIndexer')
    const indexer = new FileIndexer()

    // 收集进度
    let lastProgress = { currentFile: 0, totalFiles: 0 }
    let errorCount = 0

    // 监听进度
    const onProgress = (progress: any) => {
      if (progress.currentFile !== lastProgress.currentFile) {
        lastProgress = progress
        if (progress.currentFile % 100 === 0) {
          log(`进度: ${progress.currentFile}/${progress.totalFiles} - ${progress.currentPath}`)
        }
      }
    }

    log('开始索引 C:\\Users 目录...')
    log('='.repeat(80))

    await indexer.startIndexing(['C:\\Users'], {
      excludeNodeModules: true,
      onProgress
    })

    const finalProgress = indexer.getProgress()
    const duration = Date.now() - startTime

    log('='.repeat(80))
    log('索引完成!')
    log(`总文件数: ${finalProgress.totalFiles}`)
    log(`索引文件数: ${finalProgress.currentFile}`)
    log(`耗时: ${(duration / 1000).toFixed(2)} 秒`)
    if (duration > 0) {
      log(`速度: ${Math.round(finalProgress.currentFile / (duration / 1000))} 文件/秒`)
    }

  } catch (error: any) {
    log(`索引过程中发生错误: ${error.message}`)
    log(`错误堆栈: ${error.stack}`)
  }

  // 保存日志
  const finalOutput = outputFile.replace('.log', `-${Date.now()}.log`)
  await fs.writeFile(finalOutput, logs.join('\n'), 'utf-8')
  console.log(`\n日志已保存到: ${finalOutput}`)
}

main().catch(console.error)
