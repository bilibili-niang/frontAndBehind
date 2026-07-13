/**
 * FileService 测试脚本
 *
 * 测试文件服务的核心功能：
 * 1. 搜索文件
 * 2. 按分类获取文件
 * 3. 获取文件分类计数
 * 4. 计算文件哈希
 * 5. 获取缩略图
 *
 * 运行方式：
 * cd backend/apps/fileManagerServer
 * npx tsx src/.test/everything/fileService.test.ts
 */

import dotenv from 'dotenv'
import path from 'path'

// 加载环境变量
dotenv.config({ path: path.join(process.cwd(), '.env') })

import { initSequelize } from '../../config/sequelize'
import { FileService } from '../../services/fileService'
import path from 'path'
import fs from 'fs'

async function testFileService() {
  console.log('=== FileService 测试开始 ===\n')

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

  const fileService = FileService.getInstance()

  // 测试 1: 启动 Everything
  console.log('【测试 1】启动 Everything')
  try {
    await fileService.startEverything()
    console.log('✅ 测试 1 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 1 失败:', error.message, '\n')
    return
  }

  // 测试 2: 获取 Everything 状态
  console.log('【测试 2】获取 Everything 状态')
  try {
    const status = await fileService.getEverythingStatus()
    console.log('状态:', status)
    if (status.isRunning && status.isReady) {
      console.log('✅ 测试 2 通过\n')
    } else {
      console.log('❌ 测试 2 失败：Everything 未就绪\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 2 失败:', error.message, '\n')
  }

  // 测试 3: 搜索文件
  console.log('【测试 3】搜索文件')
  try {
    const result = await fileService.searchFiles('*', 1, 5)
    console.log('搜索结果:', {
      total: result.total,
      filesCount: result.files.length,
      firstFile: result.files[0] ? {
        name: result.files[0].name,
        path: result.files[0].path,
        size: result.files[0].size
      } : null
    })
    if (result.files.length > 0) {
      console.log('✅ 测试 3 通过\n')
    } else {
      console.log('⚠️ 测试 3 警告：没有搜索结果\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 3 失败:', error.message, '\n')
  }

  // 测试 4: 按分类获取文件
  console.log('【测试 4】按分类获取文件（image）')
  try {
    const result = await fileService.getFilesByCategory('image', 1, 3)
    console.log('图片文件数量:', result.files.length)
    result.files.forEach((file, i) => {
      console.log(`  ${i + 1}. ${file.name} (${file.extension})`)
    })
    console.log('✅ 测试 4 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 4 失败:', error.message, '\n')
  }

  // 测试 5: 获取文件分类计数
  console.log('【测试 5】获取文件分类计数')
  try {
    const counts = await fileService.getFileCounts()
    console.log('分类计数:', counts)
    if (counts.all > 0) {
      console.log('✅ 测试 5 通过\n')
    } else {
      console.log('⚠️ 测试 5 警告：没有文件\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 5 失败:', error.message, '\n')
  }

  // 测试 6: 计算文件哈希
  console.log('【测试 6】计算文件哈希')
  try {
    // 先找一个存在的文件
    const searchResult = await fileService.searchFiles('*', 1, 1)
    if (searchResult.files.length > 0) {
      const filePath = searchResult.files[0].path
      console.log('计算哈希:', filePath)
      const hash = await fileService.calculateHash(filePath)
      console.log('哈希值:', hash)
      if (hash && hash.length > 0) {
        console.log('✅ 测试 6 通过\n')
      } else {
        console.log('❌ 测试 6 失败：哈希值为空\n')
      }
    } else {
      console.log('⚠️ 测试 6 跳过：没有文件\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 6 失败:', error.message, '\n')
  }

  // 测试 7: 获取缩略图
  console.log('【测试 7】获取缩略图')
  try {
    // 先找一个图片文件
    const searchResult = await fileService.searchFiles('*', 1, 1, { fileType: 'image' })
    if (searchResult.files.length > 0) {
      const filePath = searchResult.files[0].path
      console.log('获取缩略图:', filePath)
      const thumbnail = await fileService.getThumbnail(filePath)
      console.log('缩略图:', thumbnail)
      console.log('✅ 测试 7 通过\n')
    } else {
      console.log('⚠️ 测试 7 跳过：没有图片文件\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 7 失败:', error.message, '\n')
  }

  // 测试 8: 获取目录建议
  console.log('【测试 8】获取目录建议')
  try {
    const suggestions = await fileService.getDirectorySuggestions('Z:\\frontAndBehind', 5)
    console.log('目录建议:', suggestions)
    console.log('✅ 测试 8 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 8 失败:', error.message, '\n')
  }

  console.log('=== FileService 测试完成 ===')
}

// 运行测试
testFileService().catch(console.error)
