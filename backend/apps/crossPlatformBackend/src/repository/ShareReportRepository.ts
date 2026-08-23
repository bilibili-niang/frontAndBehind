/**
 * ShareReport Repository
 *
 * Story: 1-3-repository-layer (Task 7)
 */

import { BaseRepository } from './BaseRepository'
import { FindOptions } from 'sequelize'
import ShareReport from '@/schema/share/ShareReport'

export default class ShareReportRepository extends BaseRepository<ShareReport> {
  constructor() {
    super(ShareReport)
  }

  findAll(options?: FindOptions): Promise<ShareReport[]> {
    return this.model.findAll(options)
  }
}