/**
 * 缩略图生成测试脚本
 * 测试 C:/Users/admin/Downloads/background 目录下的图片
 */
import path from 'path'
import fs from 'fs'
import { ThumbnailService } from './thumbnailService'

async function main() {
  const service = ThumbnailService.getInstance()
  const testDir = 'C:/Users/admin/Downloads/background'

  console.log('=== 缩略图生成测试 ===\n')
  console.log('测试目录:', testDir)
  console.log('')

  const files = fs.readdirSync(testDir)
  const mediaFiles = files.filter(f => {
    const ext = path.extname(f).toLowerCase().replace('.', '')
    return service.isMediaFile(ext)
  })

  console.log(`找到 ${mediaFiles.length} 个媒体文件\n`)

  // 测试前3个文件
  const testFiles = mediaFiles.slice(0, 3)

  for (const file of testFiles) {
    const filePath = path.join(testDir, file)
    const ext = path.extname(file).toLowerCase().replace('.', '')
    const stats = fs.statSync(filePath)

    console.log(`\n--- 测试: ${file} ---`)
    console.log(`路径: ${filePath}`)
    console.log(`大小: ${(stats.size / 1024).toFixed(2)} KB`)
    console.log(`类型: ${service.isImageFile(ext) ? '图片' : '视频'}`)

    const startTime = Date.now()
    const fileId = Math.floor(Date.now() / 1000)

    try {
      const result = await service.generateImageThumbnail(filePath, fileId, stats.size)
      const elapsed = Date.now() - startTime

      if (result.success) {
        // 保存到数据库
        const saved = await service.saveThumbnailRecord(fileId, result, 'image', stats.size)
        const dbRecord = await service.getThumbnail(fileId)

        console.log(`✅ 生成成功!`)
        console.log(`   输出路径: ${result.thumbnailPath}`)
        console.log(`   尺寸: ${result.width}x${result.height}`)
        console.log(`   文件大小: ${(result.fileSize / 1024).toFixed(2)} KB`)
        console.log(`   格式: ${result.format}`)
        console.log(`   耗时: ${elapsed}ms`)
        console.log(`   数据库保存: ${saved ? '✅ 成功' : '❌ 失败'}`)
        if (dbRecord) {
          console.log(`   数据库记录 ID: ${dbRecord.id}`)
          console.log(`   数据库路径: ${dbRecord.thumbnailPath}`)
        }
      } else {
        console.log(`❌ 生成失败: ${result.error}`)
      }
    } catch (error: any) {
      console.log(`❌ 异常: ${error.message || error}`)
    }
  }

  console.log('\n=== 测试完成 ===')
}

main().catch(console.error)
