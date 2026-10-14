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
}

export interface BlogArticleDetailData extends BlogArticleSummary {
  content: string
  /** 后端公开详情返回完整模型行；作者本人据此在详情页显示编辑入口（归属校验后端强制） */
  authorId: string
}

export interface BlogSavePayload {
  title: string
  content: string
  status: 0 | 1
  summary?: string
  coverUrl?: string
}

/** C 端公开分页列表（仅已发布） */
export const getBlogArticles = (params: { current: number; size: number; keyword?: string }) =>
  reqResolve(request.get('/api/blog/articles', { params, noToken: true, ignoreLogin: true }))

/** C 端公开详情（仅已发布；后端副作用：阅读数 +1） */
export const getBlogArticleDetail = (id: string) =>
  reqResolve(request.get(`/api/blog/articles/${id}`, { noToken: true, ignoreLogin: true }))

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
