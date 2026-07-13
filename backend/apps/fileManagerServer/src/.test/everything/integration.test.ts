/**
 * 综合集成测试脚本
 *
 * 测试完整的文件搜索流程：
 * 1. 启动 Everything
 * 2. 搜索文件
 * 3. 计算哈希（按需）
 * 4. 生成缩略图（按需）
 * 5. 验证数据一致性
 *
 * 运行方式：
 * cd backend/apps/fileManagerServer
 * npx tsx src/.test/everything/integration.test.ts
 */

import dotenv from 'dotenv'
import path from 'path'

// 加载环境变量
dotenv.config({ path: path.join(process.cwd(), '.env') })

import { initSequelize } from '../../config/sequelize'
import { FileService } from '../../services/fileService'
import { EverythingService } from '../../services/everythingService'
import { fileMetadataRepo, fileThumbnailRepo } from '../../repository/sequelize'

async function testIntegration() {
  console.log('=== 综合集成测试开始 ===\n')

  // 初始化数据库
  console.log('【初始化】连接数据库')
  try {
    const seq = initSequelize()
    await seq.authenticate()
    await seq.sync()
    console.log('数据库连接成功\n')
  } catch (error: any) {
    console.log('❌ 数据库连接失败:', error.message, '\n')
    return
  }

  const everything = EverythingService.getInstance()
  const fileService = FileService.getInstance()

  // 测试 1: 完整启动流程
  console.log('【测试 1】完整启动流程')
  try {
    await everything.start()
    const status = await everything.getIndexStatus()
    console.log('Everything 状态:', status)
    if (status.isRunning && status.isReady) {
      console.log('✅ 测试 1 通过\n')
    } else {
      console.log('❌ 测试 1 失败\n')
      return
    }
  } catch (error: any) {
    console.log('❌ 测试 1 失败:', error.message, '\n')
    return
  }

  // 测试 2: 搜索并获取元数据
  console.log('【测试 2】搜索并获取元数据')
  try {
    const result = await fileService.searchFiles('*', 1, 3)
    console.log('搜索结果数量:', result.files.length)

    for (const file of result.files) {
      console.log(`\n文件: ${file.name}`)
      console.log(`  路径: ${file.path}`)
      console.log(`  大小: ${file.size} 字节`)
      console.log(`  修改时间: ${file.dateModified}`)
      console.log(`  哈希: ${file.hash || '(未计算)'}`)
      console.log(`  缩略图: ${file.thumbnail ? '有' : '无'}`)
    }
    console.log('\n✅ 测试 2 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 2 失败:', error.message, '\n')
  }

  // 测试 3: 按需计算哈希
  console.log('【测试 3】按需计算哈希')
  try {
    const result = await fileService.searchFiles('*', 1, 1)
    if (result.files.length > 0) {
      const file = result.files[0]
      console.log('计算哈希:', file.name)

      // 第一次计算
      const hash1 = await fileService.calculateHash(file.path)
      console.log('第一次哈希:', hash1)

      // 第二次应该从缓存获取
      const hash2 = await fileService.calculateHash(file.path)
      console.log('第二次哈希（缓存）:', hash2)

      if (hash1 === hash2 && hash1.length > 0) {
        console.log('✅ 测试 3 通过\n')
      } else {
        console.log('❌ 测试 3 失败：哈希不一致\n')
      }
    } else {
      console.log('⚠️ 测试 3 跳过：没有文件\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 3 失败:', error.message, '\n')
  }

  // 测试 4: 数据库记录验证
  console.log('【测试 4】数据库记录验证')
  try {
    const metadataStats = await fileMetadataRepo.getStats()
    console.log('元数据统计:', metadataStats)

    const thumbnailStats = await fileThumbnailRepo.getStats()
    console.log('缩略图统计:', thumbnailStats)

    console.log('✅ 测试 4 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 4 失败:', error.message, '\n')
  }

  // 测试 5: 搜索性能测试
  console.log('【测试 5】搜索性能测试')
  try {
    const startTime = Date.now()
    const iterations = 5

    for (let i = 0; i < iterations; i++) {
      await everything.search({ query: '*', limit: 10 })
    }

    const endTime = Date.now()
    const avgTime = (endTime - startTime) / iterations
    console.log(`平均搜索时间: ${avgTime.toFixed(2)} ms (${iterations} 次)`)

    if (avgTime < 1000) {
      console.log('✅ 测试 5 通过\n')
    } else {
      console.log('⚠️ 测试 5 警告：搜索较慢\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 5 失败:', error.message, '\n')
  }

  // 测试 6: 分类搜索
  console.log('【测试 6】分类搜索')
  try {
    const categories = ['image', 'document', 'code', 'video', 'audio']

    for (const category of categories) {
      const result = await fileService.getFilesByCategory(category, 1, 1)
      console.log(`${category}: ${result.files.length} 个文件`)
    }
    console.log('✅ 测试 6 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 6 失败:', error.message, '\n')
  }

  // 测试 7: 错误处理
  console.log('【测试 7】错误处理')
  try {
    // 测试计算不存在文件的哈希
    try {
      await fileService.calculateHash('C:\\nonexistent\\file.txt')
      console.log('❌ 测试 7 失败：应该抛出错误\n')
    } catch (error) {
      console.log('正确处理不存在的文件错误')
    }

    console.log('✅ 测试 7 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 7 失败:', error.message, '\n')
  }

  console.log('=== 综合集成测试完成 ===')
}

// 运行测试
testIntegration().catch(console.error)
