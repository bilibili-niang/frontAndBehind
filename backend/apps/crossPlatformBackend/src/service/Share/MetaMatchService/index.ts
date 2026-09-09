/**
 * MetaMatchService - 影视元数据手动匹配（多来源，2026-09-09）
 *
 * 2026-09-09 从 TmdbMetaService.searchTmdb/manualBindTmdb 泛化迁出：
 * 搜索/绑定按 source 路由到 MetaProvider（tmdb/bangumi），落库形态统一为 TmdbMetaColumn。
 * 自动富化链路（批量任务/WS 进度/标题匹配）仍归 TmdbMetaService，本 Service 只管手动操作。
 */
import { BusinessError } from '@behind/utils'
import { detailOnlyLogger } from '@/config/log4j'
import type { TmdbMetaColumn, TmdbMetaSource } from '@/schema/share/Share'
import ShareRepository from '@/repository/ShareRepository'
import { getMetaProvider, type MetaSearchResult } from '@/service/Share/MetaProvider'


export default class MetaMatchService {
  private shareRepo = new ShareRepository()

  /** 搜索影视条目（管理端手动匹配弹窗用，来源可选） */
  async search(
    query: string,
    type: 'movie' | 'tv',
    page = 1,
    source: TmdbMetaSource = 'tmdb'
  ): Promise<MetaSearchResult> {
    if (!query.trim()) throw new BusinessError('请提供搜索关键词', 400)
    return getMetaProvider(source).search(query, type, page)
  }

  /** 手动绑定指定来源条目到 share（绑定后自动匹配跳过，manualMatch=true） */
  async manualBind(
    shareId: string,
    externalId: number,
    mediaType: 'movie' | 'tv',
    source: TmdbMetaSource = 'tmdb'
  ): Promise<TmdbMetaColumn> {
    // 1. 查询来源平台详情（输出已带 source 标记）
    const meta = await getMetaProvider(source).fetchDetail(externalId, mediaType)

    // 2. 标记为手动匹配
    meta.manualMatched = true

    // 3. 更新 share 记录（设置 manualMatch=true）
    const affected = await this.shareRepo.update(shareId, {
      tmdbMeta: meta,
      manualMatch: true
    })
    if (!affected) throw new BusinessError('分享不存在', 404)

    detailOnlyLogger.info(
      `[MetaMatchService] 手动绑定 ${shareId.slice(0, 8)} → ${meta.title}(${meta.year}) source=${source} id=${externalId}`
    )
    return meta
  }
}

export const metaMatchService = new MetaMatchService()
