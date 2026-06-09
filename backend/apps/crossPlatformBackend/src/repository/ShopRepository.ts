import Shop from '@/schema/shop'
import { BaseRepository } from './BaseRepository'

/**
 * 门店 Repository
 * 负责门店相关的数据访问
 */
export class ShopRepository extends BaseRepository<Shop> {
  constructor() {
    super(Shop)
  }

  /**
   * 根据编码查找门店
   * @param code 门店编码
   * @returns 门店实例或 null
   */
  async findByCode(code: string): Promise<Shop | null> {
    return await this.model.findOne({ where: { code } })
  }
}

export const shopRepository = new ShopRepository()
