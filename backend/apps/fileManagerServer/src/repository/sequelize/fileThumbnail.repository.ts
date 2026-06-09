import FileThumbnailModel from '../../schema/fileThumbnail'
import { BaseSequelizeRepository } from './base.repository'

export class FileThumbnailRepository extends BaseSequelizeRepository<FileThumbnailModel> {
  constructor() {
    super(FileThumbnailModel)
  }

  /**
   * 根据文件 ID 查找缩略图
   */
  async findByFileId(fileId: bigint): Promise<FileThumbnailModel | null> {
    return this.model.findOne({
      where: { fileId }
    })
  }

  /**
   * 创建或更新缩略图记录
   */
  async upsertThumbnail(data: {
    fileId: bigint
    thumbnailPath: string
    thumbnailType: string
    width: number
    height: number
    fileSize: number
    format: string
    originalSize: number
  }): Promise<FileThumbnailModel> {
    const [instance, created] = await this.model.findOrCreate({
      where: { fileId: data.fileId },
      defaults: {
        fileId: data.fileId,
        thumbnailPath: data.thumbnailPath,
        thumbnailType: data.thumbnailType,
        width: data.width,
        height: data.height,
        fileSize: data.fileSize,
        format: data.format,
        originalSize: data.originalSize
      }
    })

    if (!created) {
      await instance.update({
        thumbnailPath: data.thumbnailPath,
        thumbnailType: data.thumbnailType,
        width: data.width,
        height: data.height,
        fileSize: data.fileSize,
        format: data.format,
        originalSize: data.originalSize
      })
    }

    return instance
  }

  /**
   * 删除指定文件的缩略图
   */
  async deleteByFileId(fileId: bigint): Promise<void> {
    await this.model.destroy({
      where: { fileId }
    })
  }

  /**
   * 批量获取文件的缩略图信息
   */
  async findByFileIds(fileIds: bigint[]): Promise<FileThumbnailModel[]> {
    if (fileIds.length === 0) return []
    return this.model.findAll({
      where: { fileId: fileIds }
    })
  }

  /**
   * 获取缩略图统计信息
   */
  async getStats(): Promise<{
    totalThumbnails: number
    totalSize: number
    byType: Record<string, number>
  }> {
    const all = await this.model.findAll()

    const byType: Record<string, number> = {}
    let totalSize = 0

    for (const item of all) {
      const type = item.thumbnailType || 'unknown'
      byType[type] = (byType[type] || 0) + 1
      totalSize += Number(item.fileSize) || 0
    }

    return {
      totalThumbnails: all.length,
      totalSize,
      byType
    }
  }

  /**
   * 清理孤立的缩略图记录（文件已被删除但缩略图记录存在）
   */
  async cleanupOrphaned(): Promise<number> {
    // 这个方法需要在 Service 层配合 FileSequelizeRepository 来实现
    // 这里只删除记录，不处理文件
    return 0
  }
}

export const fileThumbnailRepo = new FileThumbnailRepository()
