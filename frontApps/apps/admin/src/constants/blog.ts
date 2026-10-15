/**
 * 博客分类字典（与后端 config/blogEnums.ts 人工同步，2026-10-15）
 */
export const BLOG_CATEGORIES = [
  { key: 'resource', name: '网盘资源' },
  { key: 'tutorial', name: '教程' },
  { key: 'tech', name: '技术分享' },
  { key: 'product', name: '产品动态' },
  { key: 'essay', name: '随笔' },
] as const

export type BlogCategoryKey = (typeof BLOG_CATEGORIES)[number]['key']

export const blogCategoryName = (key: string | null | undefined): string =>
  BLOG_CATEGORIES.find((c) => c.key === key)?.name ?? ''
