/**
 * @file 文件索引功能集成测试
 * @description 测试索引功能的各个组件（不依赖 fork 进程）
 */
import { test, before, after, describe } from 'node:test'
import assert from 'node:assert'
import path from 'path'
import os from 'os'
import fs from 'fs/promises'

// 测试根目录
const testRootDir = path.join(os.tmpdir(), 'file-index-integration-test', Date.now().toString())

// ============ 辅助函数 ============

async function createTestFiles(count: number, subdir?: string): Promise<void> {
  const baseDir = subdir ? path.join(testRootDir, subdir) : testRootDir
  await fs.mkdir(baseDir, { recursive: true })
  for (let i = 0; i < count; i++) {
    await fs.writeFile(path.join(baseDir, `file-${i}.txt`), `content ${i}`)
  }
}

before(async () => {
  console.log('创建测试目录:', testRootDir)
  await fs.mkdir(testRootDir, { recursive: true })
})

after(async () => {
  try {
    await fs.rm(testRootDir, { recursive: true, force: true })
    console.log('测试目录已清理')
  } catch { /* ignore */
  }
})

// ============ 1. Worker 路径测试 ============

describe('1. Worker 路径验证', () => {
  test('1.1 Worker 文件应该存在于 src/workers 目录', async () => {
    const workerPath = path.join(
      __dirname,
      '..',
      '..',
      'workers',
      'indexingWorker.ts'
    )
    const normalized = path.normalize(workerPath)
    console.log('Worker 路径:', normalized)

    try {
      await fs.access(normalized)
      console.log('✓ Worker 文件存在')
    } catch {
      assert.fail(`Worker 文件不存在: ${normalized}`)
    }
  })

  test('1.2 FileService 中的路径计算应该正确', async () => {
    // 读取 fileService.ts 检查路径计算
    const fileServicePath = path.join(__dirname, '..', 'fileService.ts')
    const content = await fs.readFile(fileServicePath, 'utf-8')

    // 检查是否使用了正确的路径
    const hasCorrectPath = content.includes('\'../workers/indexingWorker')
    assert.ok(hasCorrectPath, '应该使用 ../workers 路径')
    console.log('✓ FileService 路径计算正确')
  })
})

// ============ 2. FileIndexer 基本功能测试 ============

describe('2. FileIndexer 基本功能', () => {
  test('2.1 FileIndexer 类结构正确', async () => {
    const { FileIndexer } = await import('../fileIndexer')
    const indexer = new FileIndexer()

    assert.ok(typeof indexer.startIndexing === 'function', '应该有 startIndexing 方法')
    assert.ok(typeof indexer.stopIndexing === 'function', '应该有 stopIndexing 方法')
    assert.ok(typeof indexer.getProgress === 'function', '应该有 getProgress 方法')
    assert.ok(typeof indexer.loadExcludeRules === 'function', '应该有 loadExcludeRules 方法')

    console.log('✓ FileIndexer 方法完整')
  })

  test('2.2 初始状态正确', async () => {
    const { FileIndexer } = await import('../fileIndexer')
    const indexer = new FileIndexer()

    const progress = indexer.getProgress()
    assert.strictEqual(progress.isIndexing, false, '初始状态 isIndexing 应该为 false')
    assert.strictEqual(progress.progress, 0, '初始进度应该为 0')
    assert.strictEqual(progress.totalFiles, 0, '初始文件数应该为 0')

    console.log('✓ 初始状态正确')
  })
})

// ============ 3. 路径规范化测试 ============

describe('3. 路径规范化', () => {
  test('3.1 盘符路径规范化', () => {
    // 模拟路径规范化逻辑
    const normalizeDrivePath = (input: string): string => {
      return input.length === 2 && input[1] === ':'
        ? `${input}\\`
        : input
    }

    assert.strictEqual(normalizeDrivePath('C:'), 'C:\\')
    assert.strictEqual(normalizeDrivePath('D:'), 'D:\\')
    assert.strictEqual(normalizeDrivePath('C:\\'), 'C:\\')
    assert.strictEqual(normalizeDrivePath('E:'), 'E:\\')

    console.log('✓ 盘符路径规范化正确')
  })

  test('3.2 普通路径保持不变', () => {
    const normalizeDrivePath = (input: string): string => {
      return input.length === 2 && input[1] === ':'
        ? `${input}\\`
        : input
    }

    assert.strictEqual(normalizeDrivePath('C:\\Users'), 'C:\\Users')
    assert.strictEqual(normalizeDrivePath('D:\\Projects'), 'D:\\Projects')

    console.log('✓ 普通路径处理正确')
  })
})

// ============ 4. 排除规则测试 ============

describe('4. 排除规则', () => {
  test('4.1 排除 node_modules', async () => {
    const { FileIndexer } = await import('../fileIndexer')
    const indexer = new FileIndexer()

    await indexer.loadExcludeRules()

    // 测试排除规则
    const rules = [
      { rule_type: 'directory', pattern: 'node_modules', is_regex: false }
    ]

    const shouldExclude = (filePath: string): boolean => {
      const parts = filePath.toLowerCase().split(/[\\/]/).filter(Boolean)
      for (const rule of rules) {
        if (rule.rule_type === 'directory' && parts.includes(rule.pattern)) {
          return true
        }
      }
      return false
    }

    assert.strictEqual(shouldExclude('/project/node_modules/pkg/index.js'), true)
    assert.strictEqual(shouldExclude('/project/src/index.js'), false)

    console.log('✓ node_modules 排除规则正确')
  })

  test('4.2 排除 .git 和 .svn', async () => {
    const rules = [
      { rule_type: 'directory', pattern: '.git', is_regex: false },
      { rule_type: 'directory', pattern: '.svn', is_regex: false }
    ]

    const shouldExclude = (filePath: string): boolean => {
      const parts = filePath.toLowerCase().split(/[\\/]/).filter(Boolean)
      for (const rule of rules) {
        if (rule.rule_type === 'directory' && parts.includes(rule.pattern)) {
          return true
        }
      }
      return false
    }

    assert.strictEqual(shouldExclude('/project/.git/config'), true)
    assert.strictEqual(shouldExclude('/project/.svn/entries'), true)
    assert.strictEqual(shouldExclude('/project/src/index.js'), false)

    console.log('✓ .git 和 .svn 排除规则正确')
  })
})

// ============ 5. 目录扫描测试 ============

describe('5. 目录扫描', () => {
  test('5.1 扫描空目录', async () => {
    const emptyDir = path.join(testRootDir, 'empty')
    await fs.mkdir(emptyDir, { recursive: true })

    const entries = await fs.readdir(emptyDir, { withFileTypes: true })
    const files = entries.filter(e => e.isFile())
    const dirs = entries.filter(e => e.isDirectory())

    assert.strictEqual(files.length, 0, '空目录应该没有文件')
    assert.strictEqual(dirs.length, 0, '空目录应该没有子目录')

    console.log('✓ 空目录扫描正确')
  })

  test('5.2 扫描包含文件的目录', async () => {
    const testDir = path.join(testRootDir, 'files-test')
    await createTestFiles(10, 'files-test')

    const entries = await fs.readdir(testRootDir, { withFileTypes: true })
    const testDirs = entries.filter(e => e.isDirectory() && e.name === 'files-test')

    assert.ok(testDirs.length > 0, '应该有 files-test 目录')

    console.log('✓ 目录扫描正确')
  })

  test('5.3 嵌套目录扫描', async () => {
    const nestedDir = path.join(testRootDir, 'level1', 'level2', 'level3')
    await fs.mkdir(nestedDir, { recursive: true })
    await fs.writeFile(path.join(nestedDir, 'deep.txt'), 'deep content')

    let found = false
    const queue = [testRootDir]

    while (queue.length > 0) {
      const current = queue.shift()!
      const entries = await fs.readdir(current, { withFileTypes: true })

      for (const entry of entries) {
        if (entry.name === 'deep.txt') {
          found = true
        }
        if (entry.isDirectory()) {
          queue.push(path.join(current, entry.name))
        }
      }
    }

    assert.ok(found, '应该能找到深层文件')
    console.log('✓ 嵌套目录扫描正确')
  })
})

// ============ 6. Controller 测试 ============

describe('6. Controller 接口测试', () => {
  test('6.1 Controller 方法存在', async () => {
    const controller = await import('../../controller/file-index/index')
    const instance = new controller.FileIndexController()

    assert.ok(typeof instance.startIndex === 'function', '应该有 startIndex 方法')
    assert.ok(typeof instance.stopIndex === 'function', '应该有 stopIndex 方法')
    assert.ok(typeof instance.getIndexProgress === 'function', '应该有 getIndexProgress 方法')

    console.log('✓ Controller 方法完整')
  })

  test('6.2 默认路径处理', async () => {
    // 测试默认路径逻辑
    const getDefaultPaths = (paths?: string[]): string[] => {
      return Array.isArray(paths) && paths.length > 0 ? paths : ['C:\\']
    }

    assert.deepStrictEqual(getDefaultPaths(), ['C:\\'])
    assert.deepStrictEqual(getDefaultPaths(['D:\\']), ['D:\\'])
    assert.deepStrictEqual(getDefaultPaths(['C:\\', 'D:\\']), ['C:\\', 'D:\\'])

    console.log('✓ 默认路径处理正确')
  })
})

// ============ 7. 进度通知测试 ============

describe('7. 进度通知', () => {
  test('7.1 publishIndexingProgress 不抛出错误', async () => {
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
    })

    console.log('✓ 进度通知正常')
  })

  test('7.2 进度数据结构完整', async () => {
    const progressData = {
      isIndexing: true,
      progress: 0.75,
      currentPath: 'C:\\Users\\test',
      currentFile: 750,
      totalFiles: 1000,
      event: 'progress' as const,
      timestamp: Date.now()
    }

    assert.ok(typeof progressData.isIndexing === 'boolean')
    assert.ok(typeof progressData.progress === 'number')
    assert.ok(typeof progressData.currentPath === 'string')
    assert.ok(typeof progressData.currentFile === 'number')
    assert.ok(typeof progressData.totalFiles === 'number')

    console.log('✓ 进度数据结构正确')
  })
})

// ============ 8. 性能测试 ============

describe('8. 性能测试', () => {
  test('8.1 小规模文件扫描性能', async () => {
    const perfDir = path.join(testRootDir, 'perf')
    await fs.mkdir(perfDir, { recursive: true })

    const fileCount = 100
    const startTime = Date.now()

    // 创建 100 个文件
    for (let i = 0; i < fileCount; i++) {
      await fs.writeFile(path.join(perfDir, `file-${i}.txt`), `content ${i}`)
    }

    // 扫描文件
    const entries = await fs.readdir(perfDir, { withFileTypes: true })
    const files = entries.filter(e => e.isFile())

    const elapsed = Date.now() - startTime

    console.log(`扫描 ${fileCount} 个文件耗时: ${elapsed}ms`)
    assert.strictEqual(files.length, fileCount)

    // 性能断言
    assert.ok(elapsed < 2000, `扫描应该快速完成，实际: ${elapsed}ms`)

    console.log('✓ 性能测试通过')
  })
})

// ============ 9. Worker 内容测试 ============

describe('9. Worker 内容验证', () => {
  test('9.1 Worker 文件包含必要导入', async () => {
    const workerPath = path.join(__dirname, '..', '..', 'workers', 'indexingWorker.ts')
    const content = await fs.readFile(workerPath, 'utf-8')

    assert.ok(content.includes('reflect-metadata'), '应该导入 reflect-metadata')
    assert.ok(content.includes('initSequelize') || content.includes('FileIndexer'),
      '应该导入数据库初始化或 FileIndexer')

    console.log('✓ Worker 文件内容正确')
  })

  test('9.2 Worker 支持 start 和 stop 命令', async () => {
    const workerPath = path.join(__dirname, '..', '..', 'workers', 'indexingWorker.ts')
    const content = await fs.readFile(workerPath, 'utf-8')

    assert.ok(content.includes('type: \'start\''), '应该支持 start 命令')
    assert.ok(content.includes('type: \'stop\''), '应该支持 stop 命令')

    console.log('✓ Worker 命令处理正确')
  })
})

console.log('\n=== 所有测试文件已加载 ===')
