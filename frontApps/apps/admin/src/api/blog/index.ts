/**
 * 博客域 API（2026-10-13 博客功能，需求：.docs/10-13/博客功能需求.md）
 * 公开读接口 noToken+ignoreLogin；管理接口走默认鉴权（401 由请求层接管）
 */
import request from '../request'
import { reqResolve } from '@pkg/utils'

export interface BlogArticleSummary {
  id: string
  title: string
  summary: string | null
  coverUrl: string | null
  status: number
  authorName: string
  readCount: number
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  /** 2026-10-15 对齐掘金：分类/标签/互动计数 */
  category?: string
  tags?: BlogTagItem[]
  likeCount?: number
  commentCount?: number
  favoritedCount?: number
  wordCount?: number
}

export interface BlogTagItem {
  id: string
  name: string
}

export interface BlogCategoryItem {
  key: string
  name: string
  articleCount: number
}

export interface BlogArticleDetailData extends BlogArticleSummary {
  content: string
  /** 后端公开详情返回完整模型行；作者本人据此在详情页显示编辑入口（归属校验后端强制） */
  authorId: string
  /** 登录态互动回填 */
  isLiked?: boolean
  isFavorited?: boolean
}

export interface BlogSavePayload {
  title: string
  content: string
  status: 0 | 1
  summary?: string
  coverUrl?: string
  /** 分类 key（白名单） */
  category?: string
  /** 标签 id 列表（保存全量重建关联） */
  tagIds?: string[]
  /** 字数（前端保存时计算） */
  wordCount?: number
}

/** C 端公开分页列表（仅已发布；category/tagId/sort 扩展） */
export const getBlogArticles = (params: {
  current: number
  size: number
  keyword?: string
  category?: string
  tagId?: string
  sort?: 'new' | 'hot'
}) => reqResolve(request.get('/api/blog/articles', { params, noToken: true, ignoreLogin: true }))

/** C 端公开详情（仅已发布；后端副作用：阅读数 +1） */
export const getBlogArticleDetail = (id: string, anon?: string) =>
  reqResolve(
    request.get(`/api/blog/articles/${id}`, {
      params: { anon },
      noToken: true,
      ignoreLogin: true,
    }),
  )

/** 我的文章列表（全状态；editor/admin） */
export const getBlogManageList = (params: {
  current: number
  size: number
  status?: number
  keyword?: string
}) => reqResolve(request.get('/api/blog/manage/articles', { params }))

/** 我的文章详情（编辑回显，草稿可读） */
export const getBlogManageDetail = (id: string) =>
  reqResolve(request.get(`/api/blog/manage/articles/${id}`))

/** 创建文章（草稿或发布） */
export const createBlogArticle = (payload: BlogSavePayload) =>
  reqResolve(request.post('/api/blog/manage/articles', payload))

/** 更新文章（全量字段；归属校验后端强制） */
export const updateBlogArticle = (id: string, payload: BlogSavePayload) =>
  reqResolve(request.put(`/api/blog/manage/articles/${id}`, payload))

/** 删除文章（软删；归属校验后端强制） */
export const deleteBlogArticle = (id: string) =>
  reqResolve(request.delete(`/api/blog/manage/articles/${id}`))


// ============ 对齐掘金改造（2026-10-15） ============

/** 分类列表（含文章数） */
export const getBlogCategories = () =>
  reqResolve(request.get('/api/blog/categories', { noToken: true, ignoreLogin: true }))

/** 标签云（按文章数降序） */
export const getBlogTagCloud = (params?: { keyword?: string; limit?: number }) =>
  reqResolve(request.get('/api/blog/tags', { params, noToken: true, ignoreLogin: true }))

/** 热门文章榜（近 30 天加权，默认 10 条） */
export const getBlogHotList = (limit = 10) =>
  reqResolve(request.get('/api/blog/articles/hot', { params: { limit }, noToken: true, ignoreLogin: true }))

/** 相关文章（同标签 > 同分类 > 热门兜底） */
export const getBlogRelated = (id: string) =>
  reqResolve(request.get(`/api/blog/articles/${id}/related`, { noToken: true, ignoreLogin: true }))

/** 文章点赞 toggle */
export const toggleBlogLike = (id: string) => reqResolve(request.post(`/api/blog/articles/${id}/like`))

/** 文章收藏 toggle */
export const toggleBlogFavorite = (id: string) => reqResolve(request.post(`/api/blog/articles/${id}/favorite`))

export interface BlogCommentItem {
  id: string
  content: string
  authorId: string
  authorName: string
  likeCount: number
  liked: boolean
  createdAt: string
  replies: Array<{
    id: string
    content: string
    authorId: string
    authorName: string
    replyToName: string | null
    likeCount: number
    liked: boolean
    deleted: boolean
    createdAt: string
  }>
}

/** 评论列表（两级；sort=hot|new） */
export const getBlogComments = (id: string, params: { current: number; size: number; sort?: 'hot' | 'new' }) =>
  reqResolve(request.get(`/api/blog/articles/${id}/comments`, { params, ignoreLogin: true }))

/** 发评论 / 回复 */
export const addBlogComment = (id: string, data: { content: string; parentId?: string; replyToName?: string }) =>
  reqResolve(request.post(`/api/blog/articles/${id}/comments`, data))

/** 评论点赞 toggle */
export const toggleBlogCommentLike = (commentId: string) =>
  reqResolve(request.post(`/api/blog/comments/${commentId}/like`))

/** 全量标签（发布弹窗数据源；editor/admin） */
export const getBlogManageTags = () => reqResolve(request.get('/api/blog/manage/tags'))

/** 新建标签（幂等） */
export const createBlogTag = (name: string) => reqResolve(request.post('/api/blog/manage/tags', { name }))
