/**
 * ShareCategory Repository
 *
 * Story: 1-3-repository-layer (Task 1)
 * 仅通用 CRUD，业务方法留 ShareCategoryService
 */

import BaseRepository from './BaseRepository'
import ShareCategory from '@/schema/share/ShareCategory'

export default class ShareCategoryRepository extends BaseRepository<ShareCategory> {
  constructor() {
    super(ShareCategory)
  }
}