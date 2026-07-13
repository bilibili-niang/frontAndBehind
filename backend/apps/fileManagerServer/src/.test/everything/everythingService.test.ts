/**
 * EverythingService 测试脚本
 *
 * 测试 Everything 服务的核心功能：
 * 1. 启动 Everything
 * 2. 搜索文件
 * 3. 获取索引状态
 *
 * 运行方式：
 * cd backend/apps/fileManagerServer
 * npx tsx src/.test/everything/everythingService.test.ts
 */

import { EverythingService } from '../../services/everythingService'

async function testEverythingService() {
  console.log('=== EverythingService 测试开始 ===\n')

  const everything = EverythingService.getInstance()

  // 测试 1: 获取索引状态（启动前）
  console.log('【测试 1】获取索引状态（启动前）')
  try {
    const statusBefore = await everything.getIndexStatus()
    console.log('状态:', statusBefore)
    console.log('✅ 测试 1 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 1 失败:', error.message, '\n')
  }

  // 测试 2: 启动 Everything
  console.log('【测试 2】启动 Everything')
  try {
    await everything.start()
    console.log('✅ 测试 2 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 2 失败:', error.message, '\n')
    return // 启动失败，后续测试无法进行
  }

  // 测试 3: 获取索引状态（启动后）
  console.log('【测试 3】获取索引状态（启动后）')
  try {
    const statusAfter = await everything.getIndexStatus()
    console.log('状态:', statusAfter)
    if (statusAfter.isRunning && statusAfter.isReady) {
      console.log('✅ 测试 3 通过\n')
    } else {
      console.log('❌ 测试 3 失败：Everything 未就绪\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 3 失败:', error.message, '\n')
  }

  // 测试 4: 搜索所有文件（限制数量）
  console.log('【测试 4】搜索所有文件（限制 5 个）')
  try {
    const results = await everything.search({
      query: '*',
      limit: 5
    })
    console.log('结果数量:', results.length)
    if (results.length > 0) {
      console.log('第一个文件:', results[0])
      console.log('✅ 测试 4 通过\n')
    } else {
      console.log('⚠️ 测试 4 警告：没有搜索到文件\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 4 失败:', error.message, '\n')
  }

  // 测试 5: 搜索指定扩展名
  console.log('【测试 5】搜索 .ts 文件（限制 3 个）')
  try {
    const results = await everything.search({
      query: '*',
      extension: 'ts',
      limit: 3
    })
    console.log('结果数量:', results.length)
    results.forEach((file, i) => {
      console.log(`  ${i + 1}. ${file.name} (${file.path})`)
    })
    console.log('✅ 测试 5 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 5 失败:', error.message, '\n')
  }

  // 测试 6: 在指定目录搜索
  console.log('【测试 6】在指定目录搜索')
  try {
    const results = await everything.search({
      query: '*',
      path: 'Z:\\frontAndBehind\\backend',
      extension: 'ts',
      limit: 3
    })
    console.log('结果数量:', results.length)
    results.forEach((file, i) => {
      console.log(`  ${i + 1}. ${file.name} (${file.path})`)
    })
    console.log('✅ 测试 6 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 6 失败:', error.message, '\n')
  }

  // 测试 7: 按大小过滤
  console.log('【测试 7】搜索大于 1MB 的文件')
  try {
    const results = await everything.search({
      query: '*',
      minSize: 1, // 1MB
      limit: 3
    })
    console.log('结果数量:', results.length)
    results.forEach((file, i) => {
      const sizeMB = (file.size / 1024 / 1024).toFixed(2)
      console.log(`  ${i + 1}. ${file.name} (${sizeMB} MB)`)
    })
    console.log('✅ 测试 7 通过\n')
  } catch (error: any) {
    console.log('❌ 测试 7 失败:', error.message, '\n')
  }

  // 测试 8: 分页
  console.log('【测试 8】分页测试')
  try {
    const page1 = await everything.search({
      query: '*',
      limit: 2,
      offset: 0
    })
    const page2 = await everything.search({
      query: '*',
      limit: 2,
      offset: 2
    })
    console.log('第1页:', page1.map(f => f.name))
    console.log('第2页:', page2.map(f => f.name))
    if (page1.length > 0 && page2.length > 0 && page1[0].name !== page2[0].name) {
      console.log('✅ 测试 8 通过\n')
    } else {
      console.log('⚠️ 测试 8 警告：分页结果可能有问题\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 8 失败:', error.message, '\n')
  }

  // 测试 9: 结果格式验证
  console.log('【测试 9】结果格式验证')
  try {
    const results = await everything.search({
      query: '*',
      limit: 1
    })
    if (results.length > 0) {
      const file = results[0]
      const hasName = typeof file.name === 'string' && file.name.length > 0
      const hasPath = typeof file.path === 'string' && file.path.length > 0
      const hasExtension = typeof file.extension === 'string'
      const hasSize = typeof file.size === 'number' && file.size >= 0
      const hasDateModified = file.dateModified instanceof Date
      const hasDateCreated = file.dateCreated instanceof Date

      console.log('字段检查:')
      console.log(`  name: ${hasName ? '✅' : '❌'} (${file.name})`)
      console.log(`  path: ${hasPath ? '✅' : '❌'} (${file.path})`)
      console.log(`  extension: ${hasExtension ? '✅' : '❌'} (${file.extension})`)
      console.log(`  size: ${hasSize ? '✅' : '❌'} (${file.size})`)
      console.log(`  dateModified: ${hasDateModified ? '✅' : '❌'} (${file.dateModified})`)
      console.log(`  dateCreated: ${hasDateCreated ? '✅' : '❌'} (${file.dateCreated})`)

      if (hasName && hasPath && hasExtension && hasSize && hasDateModified && hasDateCreated) {
        console.log('✅ 测试 9 通过\n')
      } else {
        console.log('❌ 测试 9 失败：部分字段格式不正确\n')
      }
    } else {
      console.log('⚠️ 测试 9 跳过：没有搜索结果\n')
    }
  } catch (error: any) {
    console.log('❌ 测试 9 失败:', error.message, '\n')
  }

  console.log('=== EverythingService 测试完成 ===')
}

// 运行测试
testEverythingService().catch(console.error)
