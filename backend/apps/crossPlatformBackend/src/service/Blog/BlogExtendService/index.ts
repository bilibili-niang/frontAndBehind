/**
 * BlogExtend Service - 对齐掘金改造的公开读扩展（2026-10-15）
 * 分类计数 / 标签云 / 热门榜（5min 内存缓存）/ 相关文章 / 详情增强（tags+互动态+阅读防刷）
 * 拆独立文件：与 BlogArticleService（v1 核心 CRUD）解耦，互不干扰。
 */
import { Op, Sequelize } from 'sequelize'
import BlogArticle, { BLOG_STATUS } from '@/schema/blog/BlogArticle'
import BlogArticleTag from '@/schema/blog/BlogArticleTag'
import BlogTag from '@/schema/blog/BlogTag'
import BlogUserAction from '@/schema/blog/BlogUserAction'
import { BLOG_CATEGORIES, isBlogCategory } from '@/config/blogEnums'
import db from '@/config/db'
import { BusinessError } from '@/utils'

/** 热门榜内存缓存（单实例 5min，防高频打库） */
let hotCache: { at: number; data: Array<{ id: string; title: string; readCount: number; likeCount: number }> } | null = null
const HOT_CACHE_MS = 5 * 60 * 1000

/** 阅读数防刷：同 uid 同文章 6h 只 +1（内存表，单实例重启重置可接受） */
const readGuard = new Map<string, number>()
const READ_GUARD_MS = 6 * 3600_000

const HOT_SCORE_SQL = '(`readCount` + `likeCount` * 3)'

export const blogExtendService = {
  /** 批量组装文章 tags */
  async attachTags(articleIds: string[]): Promise<Map<string, Array<{ id: string; name: string }>>> {
    if (!articleIds.length) return new Map()
    const rows: any = await db.query(
      `SELECT at2.articleId AS articleId, t.id AS tagId, t.name AS name
       FROM blog_article_tag at2
       JOIN blog_tag t ON t.id = at2.tagId AND t.deletedAt IS NULL
       WHERE at2.articleId IN (?)
       ORDER BY at2.createdAt ASC`,
      { replacements: [articleIds], type: (Sequelize as any).QueryTypes.SELECT }
    )
    const map = new Map<string, Array<{ id: string; name: string }>>()
    for (const r of rows) {
      const arr = map.get(r.articleId) ?? []
      arr.push({ id: r.tagId, name: r.name })
      map.set(r.articleId, arr)
    }
    return map
  },

  /** 分类列表（公开口径：已发布文章按分类计数，含 0 计数分类） */
  async categories(): Promise<Array<{ key: string; name: string; articleCount: number }>> {
    const rows: any = await db.query(
      `SELECT category, COUNT(*) AS n FROM blog_article
       WHERE status = :status AND deletedAt IS NULL AND category != ''
       GROUP BY category`,
      { replacements: { status: BLOG_STATUS.PUBLISHED }, type: (Sequelize as any).QueryTypes.SELECT }
    )
    const countBy = new Map<string, number>(rows.map((r: any) => [r.category as string, Number(r.n)]))
    return BLOG_CATEGORIES.map((c) => ({ key: c.key as string, name: c.name as string, articleCount: countBy.get(c.key) ?? 0 }))
  },

  /** 标签云（按文章数降序；软删标签不出现） */
  async tags(params: { keyword?: string; limit?: number }): Promise<Array<{ id: string; name: string; articleCount: number }>> {
    const limit = Math.min(params.limit ?? 30, 100)
    const kw = params.keyword?.trim()
    const rows: any = await db.query(
      `SELECT t.id, t.name, COUNT(at2.articleId) AS articleCount
       FROM blog_tag t
       LEFT JOIN blog_article_tag at2 ON at2.tagId = t.id
       WHERE t.deletedAt IS NULL ${kw ? 'AND t.name LIKE :kw' : ''}
       GROUP BY t.id, t.name
       ORDER BY articleCount DESC, t.name ASC
       LIMIT :limit`,
      { replacements: { kw: `%${kw ?? ''}%`, limit }, type: (Sequelize as any).QueryTypes.SELECT }
    )
    return rows.map((r: any) => ({ id: r.id, name: r.name, articleCount: Number(r.articleCount) }))
  },

  /** 重建文章标签关联（全量删旧插新，事务） */
  async replaceArticleTags(articleId: string, tagIds: string[]): Promise<void> {
    await db.transaction(async (t) => {
      await BlogArticleTag.destroy({ where: { articleId }, transaction: t })
      if (tagIds.length) {
        await BlogArticleTag.bulkCreate(
          tagIds.map((tagId) => ({ articleId, tagId })),
          { transaction: t, ignoreDuplicates: true }
        )
      }
    })
  },

  /** 新建标签（幂等：同名（含软删）返回既有；软删的恢复） */
  async createTag(name: string): Promise<{ id: string; name: string }> {
    const trimmed = name.trim()
    if (!trimmed || trimmed.length > 30) throw new BusinessError('标签名需 1~30 字', 400)
    const existing = await BlogTag.findOne({ where: { name: trimmed }, paranoid: false })
    if (existing) {
      if (existing.deletedAt) await existing.restore()
      return { id: existing.id, name: existing.name }
    }
    const tag = await BlogTag.create({ name: trimmed })
    return { id: tag.id, name: tag.name }
  },

  /** 全量标签（发布弹窗数据源） */
  async allTags(): Promise<Array<{ id: string; name: string }>> {
    const rows = await BlogTag.findAll({
      where: { deletedAt: null },
      attributes: ['id', 'name'],
      order: [['name', 'ASC']]
    })
    return rows.map((r) => r.get({ plain: true }) as { id: string; name: string })
  },

  /** 热门榜（近 30 天，阅读×1+点赞×3；缓存 5min） */
  async hotList(limit = 10): Promise<Array<{ id: string; title: string; readCount: number; likeCount: number }>> {
    if (hotCache && Date.now() - hotCache.at < HOT_CACHE_MS) return hotCache.data.slice(0, limit)
    const rows = await BlogArticle.findAll({
      where: {
        status: BLOG_STATUS.PUBLISHED,
        publishedAt: { [Op.gte]: new Date(Date.now() - 30 * 86400_000) }
      },
      attributes: ['id', 'title', 'readCount', 'likeCount'],
      order: [[Sequelize.literal(HOT_SCORE_SQL), 'DESC']],
      limit: 20
    })
    const data = rows.map((r) => {
      const p = r.get({ plain: true }) as any
      return { id: p.id, title: p.title, readCount: p.readCount, likeCount: p.likeCount }
    })
    hotCache = { at: Date.now(), data }
    return data.slice(0, limit)
  },

  /** 相关文章（同标签 > 同分类 > 热门兜底，去重最多 limit 条） */
  async related(articleId: string, limit = 8): Promise<Array<{ id: string; title: string; readCount: number; publishedAt: Date | null }>> {
    const article = await BlogArticle.findByPk(articleId, { attributes: ['id', 'category'] })
    if (!article) return []
    const category = (article.get({ plain: true }) as any).category as string
    const out: Array<{ id: string; title: string; readCount: number; publishedAt: Date | null }> = []
    const seen = new Set<string>([articleId])
    const push = (rows: any[]): boolean => {
      for (const p of rows) {
        if (seen.has(p.id)) continue
        seen.add(p.id)
        out.push({ id: p.id, title: p.title, readCount: Number(p.readCount), publishedAt: p.publishedAt })
        if (out.length >= limit) return false
      }
      return true
    }
    const byTag: any = await db.query(
      `SELECT DISTINCT a.id, a.title, a.readCount, a.publishedAt
       FROM blog_article_tag mine
       JOIN blog_article_tag at2 ON at2.tagId = mine.tagId
       JOIN blog_article a ON a.id = at2.articleId
       WHERE mine.articleId = :articleId AND a.status = :status AND a.deletedAt IS NULL AND a.id != :articleId
       GROUP BY a.id, a.title, a.readCount, a.publishedAt
       ORDER BY (a.readCount + a.likeCount * 3) DESC
       LIMIT :limit`,
      { replacements: { articleId, status: BLOG_STATUS.PUBLISHED, limit: limit * 2 }, type: (Sequelize as any).QueryTypes.SELECT }
    )
    if (!push(byTag)) return out
    if (category && isBlogCategory(category)) {
      const byCat = await BlogArticle.findAll({
        where: { status: BLOG_STATUS.PUBLISHED, category, id: { [Op.notIn]: [...seen] } },
        attributes: ['id', 'title', 'readCount', 'publishedAt'],
        order: [['readCount', 'DESC']],
        limit: limit * 2
      })
      if (!push(byCat.map((r) => r.get({ plain: true })))) return out
    }
    const hot = await BlogArticle.findAll({
      where: { status: BLOG_STATUS.PUBLISHED, id: { [Op.notIn]: [...seen] } },
      attributes: ['id', 'title', 'readCount', 'publishedAt'],
      order: [[Sequelize.literal(HOT_SCORE_SQL), 'DESC']],
      limit
    })
    push(hot.map((r) => r.get({ plain: true })))
    return out
  },

  /** 详情增强：tags + isLiked/isFavorited（登录态回填）+ 阅读数防刷自增 */
  async detailEnhanced(id: string, viewerId?: string, anonymousUid?: string) {
    const article = await BlogArticle.findOne({ where: { id, status: BLOG_STATUS.PUBLISHED } })
    if (!article) throw new BusinessError('文章不存在', 404)
    const uid = viewerId || anonymousUid
    let incremented = false
    if (uid) {
      const key = `${id}:${uid}`
      const now = Date.now()
      const last = readGuard.get(key) ?? 0
      if (now - last > READ_GUARD_MS) {
        readGuard.set(key, now)
        await BlogArticle.increment('readCount', { by: 1, where: { id } })
        incremented = true
      }
    }
    const plain = article.get({ plain: true }) as any
    const tagMap = await this.attachTags([id])
    let isLiked = false
    let isFavorited = false
    if (viewerId) {
      const [likes, favs] = await Promise.all([
        BlogUserAction.count({ where: { userId: viewerId, actionType: 1, targetType: 1, targetId: id } }),
        BlogUserAction.count({ where: { userId: viewerId, actionType: 2, targetType: 1, targetId: id } })
      ])
      isLiked = likes > 0
      isFavorited = favs > 0
    }
    return {
      ...plain,
      readCount: plain.readCount + (incremented ? 1 : 0),
      tags: tagMap.get(id) ?? [],
      isLiked,
      isFavorited
    }
  }
}
