/**
 * FileMetadata Repository 测试脚本
 *
 * 测试 file_metadata 表的 CRUD 操作：
 * 1. 创建记录
 * 2. 查询记录
 * 3. 更新记录
 * 4. 删除记录
 * 5. 批量操作
 *
 * 运行方式：
 * cd backend/apps/fileManagerServer
 * npx tsx src/.test/everything/fileMetadata.test.ts
 */

import dotenv from 'dotenv'
import path from 'path'

// 加载环境变量
dotenv.config({ path: path.join(process.cwd(), '.env') })

import { initSequelize } from '../../config/sequelize'
import { fileMetadataRepo } from '../../repository/sequelize'

async function testFileMetadata() {
  console.log('=== FileMetadata 测试开始 ===\n')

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

  const testFilePath = 'D:\\test\\test-file.txt'
  const testFilePath2 = 'D:\\test\\test-file2.txt'

  // 测试 1: 创建记录
  console.log('【测试 1】创建记录')
  try {
    const record = await fileMetadataRepo.upsert({
      filePath: testFilePath,
      fileName: 'test-file.txt',
      extension: 'txt',
      hash: 'abc123def456',
      hashCalculatedAt: new Date()
    })
    console.log('创建成功:', {
      id: Number(record.id),
      filePath: record.filePath,
      hash: record.hash
    })
    console.log('✅ 测试 1 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 1 失败:', error.message, '\n')
  }

  // 测试 2: 查询记录
  console.log('【测试 2】查询记录')
  try {
    const record = await fileMetadataRepo.findByPath(testFilePath)
    if (record) {
      console.log('查询成功:', {
        id: Number(record.id),
        filePath: record.filePath,
        fileName: record.fileName,
        extension: record.extension,
        hash: record.hash
      })
      console.log('✅ 测试 2 通过\n')
    } else {
      console.log('❌ 测试 2 失败：未找到记录\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 2 失败:', error.message, '\n')
  }

  // 测试 3: 更新记录（upsert）
  console.log('【测试 3】更新记录')
  try {
    const record = await fileMetadataRepo.upsert({
      filePath: testFilePath,
      fileName: 'test-file.txt',
      extension: 'txt',
      hash: 'new-hash-value-789',
      hashCalculatedAt: new Date()
    })
    console.log('更新成功:', {
      id: Number(record.id),
      hash: record.hash
    })
    if (record.hash === 'new-hash-value-789') {
      console.log('✅ 测试 3 通过\n')
    } else {
      console.log('❌ 测试 3 失败：哈希值未更新\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 3 失败:', error.message, '\n')
  }

  // 测试 4: 批量查询
  console.log('【测试 4】批量查询')
  try {
    // 先创建第二条记录
    await fileMetadataRepo.upsert({
      filePath: testFilePath2,
      fileName: 'test-file2.txt',
      extension: 'txt',
      hash: 'batch-hash-123'
    })

    const records = await fileMetadataRepo.findByPaths([testFilePath, testFilePath2])
    console.log('批量查询结果数量:', records.length)
    if (records.length === 2) {
      console.log('✅ 测试 4 通过\n')
    } else {
      console.log('❌ 测试 4 失败：期望 2 条记录，实际', records.length, '\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 4 失败:', error.message, '\n')
  }

  // 测试 5: 按哈希查询
  console.log('【测试 5】按哈希查询')
  try {
    const records = await fileMetadataRepo.findByHash('new-hash-value-789')
    console.log('查询结果数量:', records.length)
    if (records.length > 0 && records[0].filePath === testFilePath) {
      console.log('✅ 测试 5 通过\n')
    } else {
      console.log('❌ 测试 5 失败\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 5 失败:', error.message, '\n')
  }

  // 测试 6: 更新哈希
  console.log('【测试 6】更新哈希')
  try {
    await fileMetadataRepo.updateHash(testFilePath, 'updated-hash-abc')
    const record = await fileMetadataRepo.findByPath(testFilePath)
    if (record && record.hash === 'updated-hash-abc') {
      console.log('✅ 测试 6 通过\n')
    } else {
      console.log('❌ 测试 6 失败\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 6 失败:', error.message, '\n')
  }

  // 测试 7: 统计信息
  console.log('【测试 7】统计信息')
  try {
    const stats = await fileMetadataRepo.getStats()
    console.log('统计:', stats)
    if (stats.total > 0) {
      console.log('✅ 测试 7 通过\n')
    } else {
      console.log('⚠️ 测试 7 警告：没有记录\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 7 失败:', error.message, '\n')
  }

  // 测试 8: 删除记录
  console.log('【测试 8】删除记录')
  try {
    await fileMetadataRepo.deleteByPath(testFilePath)
    await fileMetadataRepo.deleteByPath(testFilePath2)

    const record1 = await fileMetadataRepo.findByPath(testFilePath)
    const record2 = await fileMetadataRepo.findByPath(testFilePath2)

    if (!record1 && !record2) {
      console.log('✅ 测试 8 通过\n')
    } else {
      console.log('❌ 测试 8 失败：记录未删除\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 8 失败:', error.message, '\n')
  }

  console.log('=== FileMetadata 测试完成 ===')
}

// 运行测试
testFileMetadata().catch(console.error)
