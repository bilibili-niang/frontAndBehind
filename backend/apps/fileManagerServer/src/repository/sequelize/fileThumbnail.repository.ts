/**
 * @file 文件缩略图仓库
 * @description 提供 file_thumbnails 表的 CRUD 操作。
 *              使用 file_path 作为唯一标识，不再依赖 files 表的自增 ID。
 */
import FileThumbnailModel from '../../schema/fileThumbnail'
import { BaseSequelizeRepository } from './base.repository'

export class FileThumbnailRepository extends BaseSequelizeRepository<FileThumbnailModel> {
  constructor() {
    super(FileThumbnailModel)
  }

  /**
   * 根据文件路径查找缩略图
   */
  async findByFilePath(filePath: string): Promise<FileThumbnailModel | null> {
    return this.model.findOne({
      where: { filePath }
    })
  }

  /**
   * 根据文件路径列表批量查找缩略图
   */
  async findByFilePaths(filePaths: string[]): Promise<FileThumbnailModel[]> {
    if (filePaths.length === 0) return []
    return this.model.findAll({
      where: { filePath: filePaths }
    })
  }

  /**
   * 创建或更新缩略图记录
   */
  async upsertThumbnail(data: {
    filePath: string
    thumbnailPath: string
    thumbnailType: string
    width: number
    height: number
    fileSize: number
    format: string
    originalSize: number
  }): Promise<FileThumbnailModel> {
    const [instance, created] = await this.model.findOrCreate({
      where: { filePath: data.filePath },
      defaults: {
        filePath: data.filePath,
        thumbnailPath: data.thumbnailPath,
        thumbnailType: data.thumbnailType as any,
        width: data.width,
        height: data.height,
        fileSize: data.fileSize,
        format: data.format as any,
        originalSize: data.originalSize
      }
    })

    if (!created) {
      await instance.update({
        thumbnailPath: data.thumbnailPath,
        thumbnailType: data.thumbnailType as any,
        width: data.width,
        height: data.height,
        fileSize: data.fileSize,
        format: data.format as any,
        originalSize: data.originalSize
      })
    }

    return instance
  }

  /**
   * 删除指定文件的缩略图
   */
  async deleteByFilePath(filePath: string): Promise<void> {
    await this.model.destroy({
      where: { filePath }
    })
  }

  /**
   * 批量获取文件的缩略图信息
   */
  async findByFilePathsList(filePaths: string[]): Promise<FileThumbnailModel[]> {
    if (filePaths.length === 0) return []
    return this.model.findAll({
      where: { filePath: filePaths }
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
   * 清理孤立的缩略图记录
   */
  async cleanupOrphaned(): Promise<number> {
    // 这个方法需要在 Service 层配合 Everything 来实现
    // 这里只删除记录，不处理文件
    return 0
  }
}

export const fileThumbnailRepo = new FileThumbnailRepository()
