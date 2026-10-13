/**
 * BlogArticle Service - 博客文章业务逻辑（2026-10-13 博客功能）
 *
 * 语义：
 * - 公开读路径只见 status=PUBLISHED；作者管理路径全状态但强制 authorId 归属
 * - summary 未传时服务端从正文去格式截 120 字（产品行为，非兜底）
 * - 阅读数在公开详情原子自增（Model.increment，禁读改写）
 * - markdown 存原文不消毒；渲染侧由 @pkg/markdown 内置 DOMPurify 白名单净化
 */

import { Op } from 'sequelize'
import BlogArticle, { BLOG_STATUS, BlogArticleAttributes } from '@/schema/blog/BlogArticle'
import { BusinessError } from '@/utils'

export type ArticleStatus = 0 | 1

export interface ArticlePayload {
  title: string
  content: string
  status: ArticleStatus
  summary?: string
  coverUrl?: string
}

const PAGE_MAX = 100

/** 列表查询不拖 MEDIUMTEXT 正文 */
const LIST_ATTRIBUTES: (keyof BlogArticleAttributes)[] = [
  'id', 'title', 'summary', 'coverUrl', 'status',
  'authorId', 'authorName', 'readCount', 'publishedAt', 'createdAt', 'updatedAt'
]

export const normalizePageSize = (value: unknown, fallback: number, max: number = PAGE_MAX): number => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.min(Math.floor(parsed), max)
}

/** markdown 去格式取纯文本（摘要截取用，纯函数） */
export const excerptFromMarkdown = (content: string, limit = 120): string => {
  const text = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.slice(0, limit)
}

export const blogArticleService = {
  /** C 端公开分页列表（仅已发布，按发布时间倒序） */
  async listPublic(params: { current: number; size: number; keyword?: string }) {
    const where: Record<string, unknown> = { status: BLOG_STATUS.PUBLISHED }
    if (params.keyword) where.title = { [Op.like]: `%${params.keyword}%` }
    const { rows, count } = await BlogArticle.findAndCountAll({
      where,
      attributes: [...LIST_ATTRIBUTES],
      order: [['publishedAt', 'DESC'], ['id', 'ASC']],
      offset: (params.current - 1) * params.size,
      limit: params.size
    })
    return {
      records: rows.map((r) => r.get({ plain: true })),
      total: count,
      current: params.current,
      size: params.size
    }
  },

  /** C 端公开详情（仅已发布）；副作用：阅读数原子自增 */
  async getPublicDetail(id: string) {
    const article = await BlogArticle.findOne({ where: { id, status: BLOG_STATUS.PUBLISHED } })
    if (!article) throw new BusinessError('文章不存在', 404)
    await BlogArticle.increment('readCount', { by: 1, where: { id } })
    const plain = article.get({ plain: true })
    return { ...plain, readCount: plain.readCount + 1 }
  },

  /** 作者视角取单篇（含草稿）；归属校验：非本人 403 */
  async getOwnArticle(id: string, authorId: string) {
    const article = await BlogArticle.findOne({ where: { id } })
    if (!article) throw new BusinessError('文章不存在', 404)
    if (article.authorId !== authorId) throw new BusinessError('只能操作自己的文章', 403)
    return article
  },

  /** 作者管理列表（本人全状态，按更新时间倒序） */
  async listOwn(params: { authorId: string; current: number; size: number; status?: number; keyword?: string }) {
    const where: Record<string, unknown> = { authorId: params.authorId }
    if (params.status !== undefined) where.status = params.status
    if (params.keyword) where.title = { [Op.like]: `%${params.keyword}%` }
    const { rows, count } = await BlogArticle.findAndCountAll({
      where,
      attributes: [...LIST_ATTRIBUTES],
      order: [['updatedAt', 'DESC'], ['id', 'ASC']],
      offset: (params.current - 1) * params.size,
      limit: params.size
    })
    return {
      records: rows.map((r) => r.get({ plain: true })),
      total: count,
      current: params.current,
      size: params.size
    }
  },

  /** 创建文章；发布态在此固化首次发布时间 */
  async create(params: { authorId: string; authorName: string; payload: ArticlePayload }) {
    const { payload } = params
    const summary = payload.summary?.trim() || excerptFromMarkdown(payload.content)
    return BlogArticle.create({
      title: payload.title,
      content: payload.content,
      summary: summary.slice(0, 500),
      coverUrl: payload.coverUrl?.trim() || null,
      status: payload.status,
      authorId: params.authorId,
      authorName: params.authorName,
      readCount: 0,
      publishedAt: payload.status === BLOG_STATUS.PUBLISHED ? new Date() : null
    })
  },

  /** 更新文章（归属校验）；草稿→发布时补首次发布时间 */
  async update(id: string, authorId: string, payload: ArticlePayload) {
    const article = await this.getOwnArticle(id, authorId)
    const publishNow = payload.status === BLOG_STATUS.PUBLISHED
      && article.status !== BLOG_STATUS.PUBLISHED
      && !article.publishedAt
    const summary = payload.summary?.trim() || excerptFromMarkdown(payload.content)
    await article.update({
      title: payload.title,
      content: payload.content,
      summary: summary.slice(0, 500),
      coverUrl: payload.coverUrl?.trim() || null,
      status: payload.status,
      ...(publishNow ? { publishedAt: new Date() } : {})
    })
    return article.reload()
  },

  /** 删除文章（软删，归属校验） */
  async remove(id: string, authorId: string) {
    const article = await this.getOwnArticle(id, authorId)
    await article.destroy()
  }
}
