/**
 * ShareComment Repository
 *
 * Story: 1-3-repository-layer (Task 6)
 */

import BaseRepository from './BaseRepository'
import ShareComment from '@/schema/share/ShareComment'

export default class ShareCommentRepository extends BaseRepository<ShareComment> {
  constructor() {
    super(ShareComment)
  }
}