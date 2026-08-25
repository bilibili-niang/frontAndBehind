import { BaseRepository } from './BaseRepository'
import PanCrawlTask from '@/schema/panCrawl/PanCrawlTask'

export default class PanCrawlTaskRepository extends BaseRepository<PanCrawlTask> {
  constructor() {
    super(PanCrawlTask)
  }
}
