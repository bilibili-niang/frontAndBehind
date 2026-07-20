/**
 * ShareTag Repository
 *
 * Story: 1-3-repository-layer (Task 2)
 */

import { BaseRepository } from './BaseRepository'
import { FindOptions } from 'sequelize'
import ShareTag from '@/schema/share/ShareTag'

export default class ShareTagRepository extends BaseRepository<ShareTag> {
  constructor() {
    super(ShareTag)
  }

  findAll(options?: FindOptions): Promise<ShareTag[]> {
    return this.model.findAll(options)
  }
}