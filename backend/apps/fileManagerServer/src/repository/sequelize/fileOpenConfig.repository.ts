import FileOpenConfigModel from '../../schema/fileOpenConfig'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export class FileOpenConfigSequelizeRepository extends BaseSequelizeRepository<FileOpenConfigModel> {
  constructor() {
    super(FileOpenConfigModel)
  }

  async findAll(): Promise<FileOpenConfigModel[]> {
    return this.model.findAll({ order: [['extension', 'asc']] })
  }

  async findByExtension(ext: string): Promise<FileOpenConfigModel | null> {
    return this.model.findOne({ where: { extension: ext } })
  }

  async save(config: {
    extension: string
    openWith?: string
  }): Promise<FileOpenConfigModel> {
    const [instance, created] = await this.model.findOrCreate({
      where: { extension: config.extension },
      defaults: {
        extension: config.extension,
        openWith: config.openWith ?? null
      }
    })
    if (!created) {
      if (config.openWith !== undefined) {
        await instance.update({ openWith: config.openWith })
      }
    }
    return instance
  }

  async deleteByExtension(extension: string): Promise<boolean> {
    try {
      const count = await this.model.destroy({ where: { extension } })
      return count > 0
    } catch {
      return false
    }
  }

  async findPage(req: PageRequest): Promise<PageResult<FileOpenConfigModel>> {
    return this.pageQuery(
      {
        defaultOrder: [['extension', 'ASC']],
        searchFields: ['extension', 'openWith'],
      },
      req,
    )
  }

  async findAllPaginated(params?: PaginationParams): Promise<PaginatedResult<FileOpenConfigModel>> {
    return this.paginate({
      order: [['extension', 'asc']]
    }, params)
  }
}

export const fileOpenConfigSequelizeRepo = new FileOpenConfigSequelizeRepository()
