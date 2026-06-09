/**
 * 检查缩略图数据库
 */
import 'reflect-metadata'
import dotenv from 'dotenv'
import path from 'path'

dotenv.config({ path: path.join(process.cwd(), '.env') })

async function main() {
  console.log('开始检查缩略图数据库...')

  const { initSequelize } = await import('../../config/sequelize')
  const { ensureDatabase } = await import('../../services/databaseInit')

  await ensureDatabase()
  const seq = initSequelize()
  await seq.authenticate()
  console.log('数据库连接成功')

  await seq.sync()
  console.log('模型同步成功')

  const { fileThumbnailRepo } = await import('../../repository/sequelize')

  const stats = await fileThumbnailRepo.getStats()
  console.log('\n缩略图统计:')
  console.log('  总数量:', stats.totalThumbnails)
  console.log('  总大小:', stats.totalSize, '字节')
  console.log('  按类型:', stats.byType)

  if (stats.totalThumbnails > 0) {
    const all = await fileThumbnailRepo.model.findAll({ limit: 5 })
    console.log('\n前5条记录:')
    all.forEach((r: any, i: number) => {
      console.log(`  ${i + 1}. fileId=${r.fileId}, type=${r.thumbnailType}, path=${r.thumbnailPath}`)
    })
  } else {
    console.log('\n没有找到缩略图记录！')
  }
}

main().catch(e => {
  console.error('错误:', e.message)
  console.error(e.stack)
})
