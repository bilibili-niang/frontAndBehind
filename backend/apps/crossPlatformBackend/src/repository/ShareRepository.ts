/**
 * Share Repository
 *
 * Story: 1-3-repository-layer (Task 3)
 * 业务方法（搜刮 / 计数维护 / 自动下架）留 ShareService
 */

import { BaseRepository } from './BaseRepository'
import Share from '@/schema/share/Share'

export default class ShareRepository extends BaseRepository<Share> {
  constructor() {
    super(Share)
  }
}