/**
 * ShareFavorite Repository
 *
 * Story: 1-3-repository-layer (Task 4)
 */

import { BaseRepository } from './BaseRepository'
import { FindOptions } from 'sequelize'
import ShareFavorite from '@/schema/share/ShareFavorite'

export default class ShareFavoriteRepository extends BaseRepository<ShareFavorite> {
  constructor() {
    super(ShareFavorite)
  }

  findAll(options?: FindOptions): Promise<ShareFavorite[]> {
    return this.model.findAll(options)
  }
}