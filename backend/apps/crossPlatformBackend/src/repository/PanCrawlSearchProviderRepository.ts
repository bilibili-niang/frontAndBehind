import { BaseRepository } from './BaseRepository'
import PanCrawlSearchProvider from '@/schema/panCrawl/PanCrawlSearchProvider'

export default class PanCrawlSearchProviderRepository extends BaseRepository<PanCrawlSearchProvider> {
  constructor() {
    super(PanCrawlSearchProvider)
  }

  /** 查询所有，按 priority 升序 */
  async findAll(): Promise<PanCrawlSearchProvider[]> {
    return this.model.findAll({ order: [['priority', 'ASC']] })
  }

  /** 按 type 查询 */
  async findByType(type: string): Promise<PanCrawlSearchProvider | null> {
    return this.model.findOne({ where: { type } as any })
  }

  /** 查询默认 Provider */
  async findDefault(): Promise<PanCrawlSearchProvider | null> {
    return this.model.findOne({ where: { isDefault: true, isEnabled: true } as any })
  }

  /** 清除所有默认标记 */
  async clearDefault(): Promise<void> {
    await this.model.update({ isDefault: false } as any, { where: { isDefault: true } as any })
  }
}
