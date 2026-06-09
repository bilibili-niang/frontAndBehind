import AppConfigModel from '../../schema/appConfig'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'

export class AppConfigSequelizeRepository extends BaseSequelizeRepository<AppConfigModel> {
  constructor() {
    super(AppConfigModel)
  }

  async getByKey(key: string): Promise<string | null> {
    const row = await this.model.findOne({ where: { configKey: key } })
    return row?.configValue ?? null
  }

  async saveByKey(key: string, value: string): Promise<void> {
    const [instance, created] = await this.model.findOrCreate({
      where: { configKey: key },
      defaults: { configKey: key, configValue: value }
    })
    if (!created) {
      await instance.update({ configValue: value })
    }
  }

  async deleteByKey(key: string): Promise<boolean> {
    try {
      const count = await this.model.destroy({ where: { configKey: key } })
      return count > 0
    } catch {
      return false
    }
  }

  async getAll(): Promise<AppConfigModel[]> {
    return this.model.findAll({ order: [['id', 'asc']] })
  }

  async findAllPaginated(params?: PaginationParams): Promise<PaginatedResult<AppConfigModel>> {
    return this.paginate({
      order: [['id', 'asc']]
    }, params)
  }
}

export const appConfigSequelizeRepo = new AppConfigSequelizeRepository()
