/**
 * @file 文件元数据仓库
 * @description 提供 file_metadata 表的 CRUD 操作，
 *              主要用于缓存 Everything 无法提供的信息（如 MD5 哈希）。
 */
import FileMetadata from '../../schema/fileMetadata'
import { BaseSequelizeRepository } from './base.repository'

export class FileMetadataRepository extends BaseSequelizeRepository<FileMetadata> {
  constructor() {
    super(FileMetadata)
  }

  /**
   * 根据文件路径查找元数据
   */
  async findByPath(filePath: string): Promise<FileMetadata | null> {
    return this.model.findOne({
      where: { filePath }
    })
  }

  /**
   * 根据文件路径列表批量查找元数据
   */
  async findByPaths(filePaths: string[]): Promise<FileMetadata[]> {
    if (filePaths.length === 0) return []
    return this.model.findAll({
      where: { filePath: filePaths }
    })
  }

  /**
   * 根据哈希值查找文件（用于去重）
   */
  async findByHash(hash: string): Promise<FileMetadata[]> {
    return this.model.findAll({
      where: { hash }
    })
  }

  /**
   * 创建或更新元数据
   *
   * 如果文件路径已存在则更新，否则创建新记录。
   */
  async upsert(data: {
    filePath: string
    fileName: string
    extension: string
    hash?: string
    hashCalculatedAt?: Date
  }): Promise<FileMetadata> {
    const [instance, created] = await this.model.findOrCreate({
      where: { filePath: data.filePath },
      defaults: {
        filePath: data.filePath,
        fileName: data.fileName,
        extension: data.extension,
        hash: data.hash || '',
        hashCalculatedAt: data.hashCalculatedAt || null,
      }
    })

    if (!created) {
      // 更新现有记录
      const updateData: any = {}
      if (data.hash !== undefined) updateData.hash = data.hash
      if (data.hashCalculatedAt !== undefined) updateData.hashCalculatedAt = data.hashCalculatedAt
      if (data.fileName !== undefined) updateData.fileName = data.fileName
      if (data.extension !== undefined) updateData.extension = data.extension

      await instance.update(updateData)
    }

    return instance
  }

  /**
   * 批量创建或更新元数据
   */
  async bulkUpsert(items: Array<{
    filePath: string
    fileName: string
    extension: string
    hash?: string
    hashCalculatedAt?: Date
  }>): Promise<void> {
    for (const item of items) {
      await this.upsert(item)
    }
  }

  /**
   * 更新哈希值
   */
  async updateHash(filePath: string, hash: string): Promise<void> {
    await this.model.update(
      { hash, hashCalculatedAt: new Date() },
      { where: { filePath } }
    )
  }

  /**
   * 根据文件路径删除元数据
   */
  async deleteByPath(filePath: string): Promise<void> {
    await this.model.destroy({
      where: { filePath }
    })
  }

  /**
   * 根据文件路径列表批量删除元数据
   */
  async deleteByPaths(filePaths: string[]): Promise<void> {
    if (filePaths.length === 0) return
    await this.model.destroy({
      where: { filePath: filePaths }
    })
  }

  /**
   * 获取未计算哈希的文件数量
   */
  async countWithoutHash(): Promise<number> {
    return this.model.count({
      where: { hash: '' }
    })
  }

  /**
   * 获取未计算哈希的文件列表（用于后台计算）
   */
  async findWithoutHash(limit = 100): Promise<FileMetadata[]> {
    return this.model.findAll({
      where: { hash: '' },
      limit
    })
  }

  /**
   * 获取统计信息
   */
  async getStats(): Promise<{
    total: number
    withHash: number
    withoutHash: number
  }> {
    const total = await this.model.count()
    const withHash = await this.model.count({
      where: { hash: '' }
    })
    return {
      total,
      withHash: total - withHash,
      withoutHash: withHash
    }
  }
}

export const fileMetadataRepo = new FileMetadataRepository()
