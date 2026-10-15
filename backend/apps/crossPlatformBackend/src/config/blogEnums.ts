/**
 * 博客分类字典（2026-10-15 对齐掘金改造：分类为平台固定枚举，不建表；与前端
 * constants/blog.ts 人工同步，同 shareEnums 先例）
 */
export const BLOG_CATEGORIES = [
  { key: 'resource', name: '网盘资源' },
  { key: 'tutorial', name: '教程' },
  { key: 'tech', name: '技术分享' },
  { key: 'product', name: '产品动态' },
  { key: 'essay', name: '随笔' }
] as const

export type BlogCategoryKey = (typeof BLOG_CATEGORIES)[number]['key']

export const BLOG_CATEGORY_KEYS: string[] = BLOG_CATEGORIES.map((c) => c.key)

export const blogCategoryName = (key: string | null | undefined): string =>
  BLOG_CATEGORIES.find((c) => c.key === key)?.name ?? ''

/** 分类是否合法（筛选/保存入参白名单） */
export const isBlogCategory = (key: string | null | undefined): key is BlogCategoryKey =>
  !!key && (BLOG_CATEGORY_KEYS as string[]).includes(key)
