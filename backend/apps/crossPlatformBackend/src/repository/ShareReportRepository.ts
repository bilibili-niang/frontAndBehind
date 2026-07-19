/**
 * ShareReport Repository
 *
 * Story: 1-3-repository-layer (Task 7)
 */

import BaseRepository from './BaseRepository'
import ShareReport from '@/schema/share/ShareReport'

export default class ShareReportRepository extends BaseRepository<ShareReport> {
  constructor() {
    super(ShareReport)
  }
}