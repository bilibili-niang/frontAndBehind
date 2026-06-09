import QrcodeConfig from '../../schema/qrcodeConfig'
import { BaseSequelizeRepository } from './base.repository'

export class QrcodeConfigSequelizeRepository extends BaseSequelizeRepository<QrcodeConfig> {
  constructor() {
    super(QrcodeConfig)
  }

  /**
   * 获取配置（表中只有 id=1 的一条记录）
   */
  async get(): Promise<QrcodeConfig | null> {
    return this.model.findByPk(1n)
  }

  /**
   * 保存配置（upsert）
   */
  async save(data: Partial<{
    base_url: string
    time_api_url: string
    append_time: boolean
    qr_size: number
    error_correction_level: string
  }>): Promise<QrcodeConfig> {
    const [instance] = await this.model.upsert({
      id: 1,
      ...data,
    } as any)
    return instance
  }
}

export const qrcodeConfigSequelizeRepo = new QrcodeConfigSequelizeRepository()
