import { Op } from 'sequelize'
import FileContentModel from '../../schema/fileContent'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'

export interface FileContentIndexStats {
  totalIndexed: number
  totalWithContent: number
  lastIndexedAt: Date | null
}

export class FileContentSequelizeRepository extends BaseSequelizeRepository<FileContentModel> {
  constructor() {
    super(FileContentModel)
  }

  async findByFileId(fileId: bigint): Promise<FileContentModel | null> {
    return this.model.findOne({ where: { fileId } })
  }

  async save(
    fileId: bigint,
    content?: string
  ): Promise<FileContentModel> {
    const [instance, created] = await this.model.findOrCreate({
      where: { fileId },
      defaults: {
        fileId,
        content: content ?? '',
        isIndexed: true
      }
    })
    if (!created) {
      const updateData: any = { isIndexed: true }
      if (content !== undefined) updateData.content = content
      await instance.update(updateData)
    }
    return instance
  }

  async deleteByFileId(fileId: bigint): Promise<FileContentModel> {
    const instance = await this.model.findOne({ where: { fileId } })
    if (!instance) throw new Error('FileContent not found')
    await instance.destroy()
    return instance
  }

  async hasContentIndex(fileId: bigint): Promise<boolean> {
    const count = await this.model.count({
      where: {
        fileId,
        isIndexed: true
      }
    })
    return count > 0
  }

  async searchContent(
    keyword: string,
    params?: PaginationParams
  ): Promise<PaginatedResult<FileContentModel>> {
    if (!keyword || keyword.trim().length === 0) {
      return {
        records: [],
        total: 0,
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 20,
        totalPages: 0,
        currentPage: params?.page ?? 1
      }
    }

    const where = {
      content: { [Op.like]: `%${keyword}%` }
    }

    return this.paginate({
      where,
      order: [['createdAt', 'desc']]
    }, params)
  }

  async getContentIndexStats(): Promise<FileContentIndexStats> {
    const [totalIndexed, totalWithContent, lastIndexed] = await Promise.all([
      this.model.count(),
      this.model.count({
        where: { isIndexed: true }
      }),
      this.model.findOne({
        order: [['updatedAt', 'desc']]
      })
    ])

    return {
      totalIndexed,
      totalWithContent,
      lastIndexedAt: lastIndexed?.updatedAt ?? null
    }
  }
}

export const fileContentSequelizeRepo = new FileContentSequelizeRepository()
