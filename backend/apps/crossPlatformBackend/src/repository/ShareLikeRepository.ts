/**
 * ShareLike Repository
 *
 * Story: 1-3-repository-layer (Task 5)
 */

import { BaseRepository } from './BaseRepository'
import { FindOptions } from 'sequelize'
import ShareLike from '@/schema/share/ShareLike'

export default class ShareLikeRepository extends BaseRepository<ShareLike> {
  constructor() {
    super(ShareLike)
  }

  findAll(options?: FindOptions): Promise<ShareLike[]> {
    return this.model.findAll(options)
  }
}