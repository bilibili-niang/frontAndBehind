import { BaseRepository } from './BaseRepository'
import PanCrawlResource from '@/schema/panCrawl/PanCrawlResource'

export default class PanCrawlResourceRepository extends BaseRepository<PanCrawlResource> {
  constructor() {
    super(PanCrawlResource)
  }
}
