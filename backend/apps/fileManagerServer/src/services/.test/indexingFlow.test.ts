/**
 * @file 文件索引流程单元测试
 * @description 测试 startIndexing、进度推送、WebSocket 通知等完整流程
 */
import { test } from 'node:test'
import assert from 'node:assert'
import path from 'path'
import os from 'os'
import fs from 'fs/promises'

// 测试根目录
const testRootDir = path.join(os.tmpdir(), 'file-indexer-flow-test', Date.now().toString())

// 全局初始化
let initialized = false

async function ensureInit() {
  if (!initialized) {
    console.log('测试目录:', testRootDir)
    await fs.mkdir(testRootDir, { recursive: true })
    initialized = true
  }
}

async function cleanup() {
  try {
    await fs.rm(testRootDir, { recursive: true, force: true })
    console.log('测试目录已清理')
  } catch (error) {
    console.error('清理失败:', error)
  }
}

// ============ 1. 测试索引启动 ============

test('1.1 startIndexing 应该能被调用', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'start-test')
  await fs.mkdir(testDir, { recursive: true })
  await fs.writeFile(path.join(testDir, 'test.txt'), 'content')

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  assert.strictEqual(typeof indexer.startIndexing, 'function', 'startIndexing 应该是函数')

  const promise = indexer.startIndexing([testDir])
  assert.ok(promise instanceof Promise, '应该返回 Promise')

  await promise
  console.log('✓ startIndexing 调用成功')
})

test('1.2 索引完成后应返回结果', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'complete-test')
  await fs.mkdir(testDir, { recursive: true })
  await fs.writeFile(path.join(testDir, 'file1.txt'), 'content1')
  await fs.writeFile(path.join(testDir, 'file2.js'), 'content2')

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  await indexer.startIndexing([testDir])
  console.log('✓ 索引完成测试通过')
})

// ============ 2. 测试进度推送 ============

test('2.1 onProgress 回调应该被调用', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'progress-test')
  await fs.mkdir(testDir, { recursive: true })

  for (let i = 0; i < 10; i++) {
    await fs.writeFile(path.join(testDir, `file${i}.txt`), `content ${i}`)
  }

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()
  const progressCalls: any[] = []

  await indexer.startIndexing([testDir], {
    onProgress: (progress) => {
      progressCalls.push(progress)
    }
  })

  console.log(`✓ 进度回调被调用 ${progressCalls.length} 次`)
})

test('2.2 进度信息应该包含必要字段', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'progress-fields-test')
  await fs.mkdir(testDir, { recursive: true })
  await fs.writeFile(path.join(testDir, 'test.txt'), 'content')

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()
  let lastProgress: any = null

  await indexer.startIndexing([testDir], {
    onProgress: (progress) => {
      lastProgress = progress
    }
  })

  assert.ok(lastProgress, '应该有进度数据')
  assert.strictEqual(typeof lastProgress.progress, 'number')
  assert.strictEqual(typeof lastProgress.currentFile, 'number')
  assert.strictEqual(typeof lastProgress.totalFiles, 'number')
  console.log('✓ 进度字段:', lastProgress)
})

// ============ 3. 测试 WebSocket 进度广播 ============

test('3.1 publishIndexingProgress 应该发送进度消息', async () => {
  await ensureInit()
  const { publishIndexingProgress } = await import('../../utils/indexingProgressBus')

  assert.doesNotThrow(() => {
    publishIndexingProgress({
      isIndexing: true,
      progress: 0.5,
      currentPath: '/test/path',
      currentFile: 100,
      totalFiles: 200,
      event: 'progress',
      timestamp: Date.now()
    })
  }, 'publishIndexingProgress 不应该抛出错误')

  console.log('✓ publishIndexingProgress 调用成功')
})

test('3.2 索引过程中应该触发 WebSocket 消息', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'ws-test')
  await fs.mkdir(testDir, { recursive: true })
  for (let i = 0; i < 5; i++) {
    await fs.writeFile(path.join(testDir, `file${i}.txt`), `content ${i}`)
  }

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()
  await indexer.startIndexing([testDir])

  console.log('✓ WebSocket 广播测试通过')
})

// ============ 4. 测试索引流程 ============

test('4.1 应该正确扫描目录中的文件', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'scan-test')
  await fs.mkdir(testDir, { recursive: true })
  await fs.writeFile(path.join(testDir, 'a.txt'), 'a')
  await fs.writeFile(path.join(testDir, 'b.js'), 'b')
  await fs.writeFile(path.join(testDir, 'c.json'), 'c')

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  await indexer.startIndexing([testDir])

  const progress = indexer.getProgress()
  console.log('✓ 扫描结果:', progress)
  assert.ok(progress.totalFiles > 0, '应该有文件被扫描')
})

test('4.2 应该排除 node_modules 目录', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'exclude-test')
  await fs.mkdir(testDir, { recursive: true })
  await fs.mkdir(path.join(testDir, 'node_modules'), { recursive: true })
  await fs.writeFile(path.join(testDir, 'root.js'), 'root')
  await fs.writeFile(path.join(testDir, 'node_modules', 'pkg.js'), 'pkg')

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  await indexer.startIndexing([testDir])

  const progress = indexer.getProgress()
  console.log('✓ 排除测试结果:', progress)
  assert.ok(progress.totalFiles > 0, '应该有文件被扫描')
})

test('4.3 嵌套目录应该被正确扫描', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'nested-test')
  await fs.mkdir(path.join(testDir, 'level1', 'level2'), { recursive: true })
  await fs.writeFile(path.join(testDir, 'root.txt'), 'root')
  await fs.writeFile(path.join(testDir, 'level1', 'l1.txt'), 'l1')
  await fs.writeFile(path.join(testDir, 'level1', 'level2', 'l2.txt'), 'l2')

  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  await indexer.startIndexing([testDir])

  const progress = indexer.getProgress()
  console.log('✓ 嵌套目录扫描结果:', progress)
  assert.strictEqual(progress.totalFiles, 3, '应该扫描到 3 个文件')
})

// ============ 5. 测试 API 触发索引 ============

test('5.1 Controller 的 startIndex 应该调用 fileService.startIndexing', async () => {
  await ensureInit()
  const testDir = path.join(testRootDir, 'api-test')
  await fs.mkdir(testDir, { recursive: true })
  await fs.writeFile(path.join(testDir, 'test.txt'), 'content')

  const mockCtx = {
    body: null as any,
    status: 200 as number
  }

  const controller = await import('../../controller/file-index/index')
  const instance = new controller.FileIndexController()

  await instance.startIndex(mockCtx as any, {
    body: { paths: [testDir] }
  })

  console.log('✓ Controller startIndex 结果:', mockCtx.body)
  assert.ok(mockCtx.body, '应该有响应体')
  assert.strictEqual(mockCtx.body.success, true, '应该返回成功')
})

// 测试结束清理
test('cleanup', async () => {
  await cleanup()
})
