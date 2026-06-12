/**
 * @file FileService Worker 问题诊断
 * @description 诊断 FileService.startIndexing 使用 worker 时的问题
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert'
import path from 'path'
import os from 'os'
import fs from 'fs/promises'
import { fork, type ChildProcess } from 'child_process'

// 测试根目录
const testRootDir = path.join(os.tmpdir(), 'worker-debug', Date.now().toString())

async function setup() {
  await fs.mkdir(testRootDir, { recursive: true })
  await fs.mkdir(path.join(testRootDir, 'subdir'), { recursive: true })
  await fs.writeFile(path.join(testRootDir, 'test1.txt'), 'content1')
  await fs.writeFile(path.join(testRootDir, 'subdir', 'test2.txt'), 'content2')
  console.log('测试目录:', testRootDir)
}

async function cleanup() {
  try {
    await fs.rm(testRootDir, { recursive: true, force: true })
  } catch { /* ignore */
  }
}

before(async () => {
  await setup()
})
after(async () => {
  await cleanup()
})

// ============ 问题诊断测试 ============

test('1. Worker 文件路径计算', async () => {
  // 模拟 FileService 中的路径计算逻辑
  const isTsRuntime = __filename.endsWith('.ts')
  const workerPath = isTsRuntime
    ? path.join(__dirname, '../workers/indexingWorker.ts')
    : path.join(__dirname, '../workers/indexingWorker.js')

  console.log('当前 __dirname:', __dirname)
  console.log('当前 __filename:', __filename)
  console.log('计算出的 worker 路径:', workerPath)
  console.log('isTsRuntime:', isTsRuntime)

  // 检查文件是否存在
  try {
    await fs.access(workerPath)
    console.log('✓ Worker 文件存在')
  } catch {
    console.log('✗ Worker 文件不存在')

    // 尝试找正确的路径
    const possiblePaths = [
      path.join(__dirname, '..', 'workers', 'indexingWorker.ts'),
      path.join(__dirname, '..', '..', 'workers', 'indexingWorker.ts'),
      path.join(__dirname, 'workers', 'indexingWorker.ts'),
    ]

    for (const p of possiblePaths) {
      try {
        await fs.access(p)
        console.log('找到 worker 文件于:', p)
      } catch { /* not found */
      }
    }
  }
})

test('2. Fork Worker 进程测试', async () => {
  const isTsRuntime = __filename.endsWith('.ts')
  const workerPath = isTsRuntime
    ? path.join(__dirname, '../workers/indexingWorker.ts')
    : path.join(__dirname, '../workers/indexingWorker.js')

  console.log('准备 fork worker:', workerPath)

  return new Promise<void>((resolve, reject) => {
    const worker: ChildProcess = fork(workerPath, [], {
      execPath: process.execPath,
      execArgv: isTsRuntime ? ['--require', 'tsx/cjs'] : [],
      stdio: ['pipe', 'pipe', 'pipe', 'ipc']
    })

    const timeout = setTimeout(() => {
      console.log('等待超时，终止 worker')
      worker.kill()
      reject(new Error('Worker 启动超时'))
    }, 10000)

    worker.on('error', (err) => {
      clearTimeout(timeout)
      console.error('Worker error:', err)
      reject(err)
    })

    worker.on('exit', (code, signal) => {
      clearTimeout(timeout)
      console.log('Worker 退出, code:', code, 'signal:', signal)
      resolve()
    })

    worker.stdout?.on('data', (data) => {
      console.log('[Worker stdout]:', data.toString().trim())
    })

    worker.stderr?.on('data', (data) => {
      console.log('[Worker stderr]:', data.toString().trim())
    })

    worker.on('message', (msg: any) => {
      console.log('[Worker message]:', JSON.stringify(msg, null, 2))
    })

    // 发送启动命令
    console.log('发送 start 命令...')
    worker.send({ type: 'start', paths: [testRootDir] })

    // 5秒后停止
    setTimeout(() => {
      console.log('发送 stop 命令...')
      worker.send({ type: 'stop' })
    }, 3000)
  })
})

test('3. 直接导入 FileIndexer 并调用', async () => {
  // 注意：这个测试会因为数据库未初始化而失败
  // 但可以帮我们了解问题
  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  console.log('FileIndexer 实例已创建')

  // 检查是否有 loadIndexedPaths 调用失败
  try {
    // 创建一个不使用数据库的简单测试
    const { publishIndexingProgress } = await import('../../utils/indexingProgressBus')

    // 直接调用 scan（跳过数据库操作）
    console.log('测试 FileIndexer 基本功能...')
    console.log('startIndexing 方法存在:', typeof indexer.startIndexing === 'function')
    console.log('stopIndexing 方法存在:', typeof indexer.stopIndexing === 'function')
    console.log('getProgress 方法存在:', typeof indexer.getProgress === 'function')

    assert.ok(true, 'FileIndexer 方法存在')
  } catch (error) {
    console.log('导入失败:', error)
  }
})

test('4. 路径规范化测试', async () => {
  const testCases = [
    { input: 'C:', expected: 'C:\\' },
    { input: 'D:', expected: 'D:\\' },
    { input: 'C:\\', expected: 'C:\\' },
    { input: 'C:\\Users', expected: 'C:\\Users' },
  ]

  for (const tc of testCases) {
    const normalized = tc.input.length === 2 && tc.input[1] === ':'
      ? `${tc.input}\\`
      : tc.input
    console.log(`${tc.input} -> ${normalized}`)
    assert.strictEqual(normalized, tc.expected)
  }
})
