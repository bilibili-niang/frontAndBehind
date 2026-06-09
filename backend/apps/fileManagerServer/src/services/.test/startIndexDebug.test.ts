/**
 * @file 启动索引接口调试测试
 * @description 诊断 /api/files/index/start 接口为什么不工作
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert'
import path from 'path'
import os from 'os'
import fs from 'fs/promises'

// 测试根目录
const testRootDir = path.join(os.tmpdir(), 'file-index-debug', Date.now().toString())

async function setup() {
  await fs.mkdir(testRootDir, { recursive: true })
  // 创建一些测试文件
  await fs.mkdir(path.join(testRootDir, 'subdir'), { recursive: true })
  await fs.writeFile(path.join(testRootDir, 'test1.txt'), 'content1')
  await fs.writeFile(path.join(testRootDir, 'subdir', 'test2.txt'), 'content2')
  console.log('测试目录:', testRootDir)
}

async function cleanup() {
  try {
    await fs.rm(testRootDir, { recursive: true, force: true })
    console.log('测试目录已清理')
  } catch (error) {
    console.error('清理失败:', error)
  }
}

before(async () => {
  await setup()
})

after(async () => {
  await cleanup()
})

// ============ 诊断测试 ============

test('1. FileService 实例获取', async () => {
  const { FileService } = await import('../fileService')
  const instance = FileService.getInstance()
  assert.ok(instance, '应该获取到 FileService 实例')
  assert.strictEqual(typeof instance.startIndexing, 'function', '应该有 startIndexing 方法')
  console.log('✓ FileService 实例正常')
})

test('2. FileIndexer 实例和 startIndexing 方法', async () => {
  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()
  assert.strictEqual(typeof indexer.startIndexing, 'function', '应该有 startIndexing 方法')
  assert.strictEqual(typeof indexer.stopIndexing, 'function', '应该有 stopIndexing 方法')
  console.log('✓ FileIndexer 实例正常')
})

test('3. FileIndexer.startIndexing 直接调用 (不使用 worker)', async () => {
  const { FileIndexer } = await import('../fileIndexer')
  const indexer = new FileIndexer()

  const progressUpdates: any[] = []

  console.log('开始直接调用 FileIndexer.startIndexing...')
  await indexer.startIndexing([testRootDir], {
    onProgress: (progress) => {
      progressUpdates.push(progress)
      console.log(`进度更新: ${progress.currentFile}/${progress.totalFiles}`)
    }
  })

  const progress = indexer.getProgress()
  console.log('最终进度:', progress)
  console.log('进度更新次数:', progressUpdates.length)

  assert.ok(progress.totalFiles >= 2, '应该索引到至少 2 个文件')
  console.log('✓ FileIndexer 直接调用成功')
})

test('4. FileService.startIndexing 调用 (使用 worker)', async () => {
  const { FileService } = await import('../fileService')
  const service = FileService.getInstance()

  console.log('调用 FileService.startIndexing...')

  // 先检查初始状态
  const initialProgress = await service.getIndexingProgress()
  console.log('初始进度:', initialProgress)

  // 启动索引
  await service.startIndexing([testRootDir])
  console.log('startIndexing 已调用')

  // 等待一下让 worker 启动
  await new Promise(resolve => setTimeout(resolve, 2000))

  // 检查进度
  const progress = await service.getIndexingProgress()
  console.log('调用后进度:', progress)

  // 停止索引
  await service.stopIndexing()
  console.log('stopIndexing 已调用')

  // 如果 isIndexing 一直是 false，说明 worker 没有工作
  if (!progress.isIndexing && progress.totalFiles === 0) {
    console.log('⚠️ 警告: isIndexing 为 false，worker 可能没有启动')
  }
})

test('5. 检查 worker 文件是否存在', async () => {
  const workerPath = path.join(__dirname, '../workers/indexingWorker.ts')
  try {
    await fs.access(workerPath)
    const content = await fs.readFile(workerPath, 'utf-8')
    console.log('worker 文件存在，长度:', content.length)
    console.log('worker 文件内容预览:', content.substring(0, 200))
    assert.ok(true, 'worker 文件存在')
  } catch (error) {
    console.error('worker 文件不存在:', error)
    assert.fail('worker 文件不存在')
  }
})

test('6. 模拟 Controller 调用流程', async () => {
  const mockCtx = {
    body: null as any,
    status: 200 as number
  }

  const controller = await import('../../controller/file-index/index')
  const instance = new controller.FileIndexController()

  console.log('调用 Controller.startIndex...')
  await instance.startIndex(mockCtx as any, {
    body: { paths: [testRootDir] }
  })

  console.log('Controller 响应:', mockCtx.body)
  assert.ok(mockCtx.body, '应该有响应体')
  assert.strictEqual(mockCtx.body.success, true, '应该返回成功')

  // 等待 worker 处理
  await new Promise(resolve => setTimeout(resolve, 3000))

  // 再次检查进度
  const { FileService } = await import('../../services/fileService')
  const service = FileService.getInstance()
  const progress = await service.getIndexingProgress()
  console.log('Controller 调用后进度:', progress)
})
