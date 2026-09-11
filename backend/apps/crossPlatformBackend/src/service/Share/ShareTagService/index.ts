import { Op } from 'sequelize'
import ShareTagType from '@/schema/share/ShareTagType'
import ShareTag from '@/schema/share/ShareTag'
import ShareTagMap from '@/schema/share/ShareTagMap'
import Share from '@/schema/share/Share'
import sequelize from '@/config/db'
import { detailOnlyLogger } from '@/config/log4j'

/** 爬取资源默认类型标签（入库自动挂载、设置标签时强制保留） */
export const DEFAULT_CRAWL_TAG_NAME = '网盘资源'

export interface TagItem {
  id: string
  typeId: string
  typeName: string
  name: string
  sort: number
  isBuiltin: boolean
  /** 引用该标签的未删除资源数 */
  shareCount: number
}

/**
 * 分享标签服务（字典式两级：类型 → 标签；资源经 shareTagMap 多对多挂标签）
 *
 * 领域护栏：
 * - isBuiltin 的类型/标签为初始词表，删除接口直接拒绝
 * - 删除标签前不做阻断式引用检查（标签是弱关联，删除时连带清 map 即可），
 *   引用数在管理页展示供人工判断
 */
export class ShareTagService {
  /** 全量类型 + 标签（含引用数），管理页与 C 端筛选项共用 */
  async getTypesWithTags(): Promise<
    Array<{ id: string; name: string; sort: number; isBuiltin: boolean; tags: TagItem[] }>
  > {
    const types = await ShareTagType.findAll({ order: [['sort', 'ASC'], ['createdAt', 'ASC']] })
    const tags = await ShareTag.findAll({ order: [['sort', 'ASC'], ['createdAt', 'ASC']] })
    // 引用数按"未删除资源"统计
    const [countRows] = await sequelize.query(`
      SELECT m.tagId AS tagId, COUNT(*) AS cnt
      FROM shareTagMap m
      JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL
      GROUP BY m.tagId
    `)
    const countByTag = new Map<string, number>(
      (countRows as Array<{ tagId: string; cnt: number | string }>).map(r => [r.tagId, Number(r.cnt)])
    )

    return types.map(t => ({
      id: t.id,
      name: t.name,
      sort: t.sort,
      isBuiltin: t.isBuiltin,
      tags: tags
        .filter(tag => tag.typeId === t.id)
        .map(tag => ({
          id: tag.id,
          typeId: tag.typeId,
          typeName: t.name,
          name: tag.name,
          sort: tag.sort,
          isBuiltin: tag.isBuiltin,
          shareCount: countByTag.get(tag.id) ?? 0,
        })),
    }))
  }

  async createType(name: string) {
    const exists = await ShareTagType.findOne({ where: { name } })
    if (exists) throw new Error(`类型「${name}」已存在`)
    const maxSort = await ShareTagType.max('sort')
    return await ShareTagType.create({ name, sort: Number(maxSort ?? 0) + 1 } as any)
  }

  async createTag(typeId: string, name: string, isBuiltin = false) {
    const exists = await ShareTag.findOne({ where: { name } })
    if (exists) throw new Error(`标签「${name}」已存在`)
    const type = await ShareTagType.findByPk(typeId)
    if (!type) throw new Error('标签类型不存在')
    const maxSort = await ShareTag.max('sort', { where: { typeId } })
    return await ShareTag.create({ typeId, name, isBuiltin, sort: Number(maxSort ?? 0) + 1 } as any)
  }

  async updateTag(id: string, name: string) {
    const tag = await ShareTag.findByPk(id)
    if (!tag) throw new Error('标签不存在')
    const dup = await ShareTag.findOne({ where: { name, id: { [Op.ne]: id } } })
    if (dup) throw new Error(`标签「${name}」已存在`)
    await tag.update({ name })
    return tag
  }

  async deleteTag(id: string) {
    const tag = await ShareTag.findByPk(id)
    if (!tag) throw new Error('标签不存在')
    if (tag.isBuiltin) throw new Error(`内置标签「${tag.name}」不可删除`)
    const transaction = await sequelize.transaction()
    try {
      await ShareTagMap.destroy({ where: { tagId: id }, transaction })
      await tag.destroy({ transaction })
      await transaction.commit()
    } catch (err) {
      await transaction.rollback()
      throw err
    }
  }

  /** 覆盖式设置资源标签（shareTagMap 全量重建）；爬取来源强制保留默认标签「网盘资源」 */
  async setShareTags(shareId: string, tagIds: string[]) {
    const validTags = tagIds.length ? await ShareTag.findAll({ where: { id: { [Op.in]: tagIds } } }) : []
    const validIdSet = new Set(validTags.map(t => t.id))
    // 「网盘资源」是爬取资源的默认类型，不允许被取消（防接口直改）
    const share = await Share.findByPk(shareId, { attributes: ['id', 'sourceType'] })
    if (share && (share as any).sourceType === 'crawl') {
      const panTag = await this.ensureTagByName(DEFAULT_CRAWL_TAG_NAME)
      validIdSet.add(panTag.id)
    }
    const validIds = [...validIdSet]
    const transaction = await sequelize.transaction()
    try {
      await ShareTagMap.destroy({ where: { shareId }, transaction })
      for (const tagId of validIds) {
        await ShareTagMap.create({ shareId, tagId } as any, { transaction })
      }
      await transaction.commit()
    } catch (err) {
      await transaction.rollback()
      throw err
    }
    detailOnlyLogger.trace(`[ShareTag] 资源 ${shareId} 标签已设置为: ${validIds.join(',') || '(空)'}`)
  }

  /** 单资源标签（详情页用） */
  async getShareTags(shareId: string): Promise<Array<{ id: string; name: string }>> {
    const maps = await ShareTagMap.findAll({ where: { shareId } })
    if (maps.length === 0) return []
    const tags = await ShareTag.findAll({ where: { id: { [Op.in]: maps.map(m => m.tagId) } } })
    return tags.map(t => ({ id: t.id, name: t.name }))
  }

  /** 批量资源的标签映射（列表页用，一次查询避免 N+1） */
  async getTagsForShares(shareIds: string[]): Promise<Map<string, Array<{ id: string; name: string }>>> {
    const result = new Map<string, Array<{ id: string; name: string }>>()
    if (shareIds.length === 0) return result
    const maps = await ShareTagMap.findAll({ where: { shareId: { [Op.in]: shareIds } } })
    if (maps.length === 0) return result
    const tags = await ShareTag.findAll({ where: { id: { [Op.in]: [...new Set(maps.map(m => m.tagId))] } } })
    const tagById = new Map(tags.map(t => [t.id, { id: t.id, name: t.name }]))
    for (const m of maps) {
      const tag = tagById.get(m.tagId)
      if (!tag) continue
      const list = result.get(m.shareId) ?? []
      list.push(tag)
      result.set(m.shareId, list)
    }
    return result
  }

  /** AND 语义：返回同时拥有全部给定标签且未删除的资源 ID */
  async findShareIdsByAllTags(tagIds: string[]): Promise<string[] | null> {
    if (tagIds.length === 0) return null
    const placeholders = tagIds.map(() => '?').join(',')
    const [rows] = await sequelize.query(
      `SELECT m.shareId AS shareId
       FROM shareTagMap m
       JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL
       WHERE m.tagId IN (${placeholders})
       GROUP BY m.shareId
       HAVING COUNT(DISTINCT m.tagId) = ?`,
      { replacements: [...tagIds, tagIds.length] }
    )
    return (rows as Array<{ shareId: string }>).map(r => r.shareId)
  }

  /** 确保标签存在（爬虫/回填用）：按名字全局查找，不存在则在首个内置类型下创建 */
  async ensureTagByName(name: string): Promise<ShareTag> {
    const exists = await ShareTag.findOne({ where: { name } })
    if (exists) return exists
    const type = (await ShareTagType.findOne({ where: { isBuiltin: true } })) ?? (await ShareTagType.findOne())
    if (!type) throw new Error('标签类型未初始化')
    return await ShareTag.create({ typeId: type.id, name, isBuiltin: false } as any)
  }

  /** 幂等挂标签（已挂则跳过） */
  async mapShareToTag(shareId: string, tagId: string) {
    const exists = await ShareTagMap.findOne({ where: { shareId, tagId } })
    if (exists) return
    await ShareTagMap.create({ shareId, tagId } as any)
  }
}

export const shareTagService = new ShareTagService()
