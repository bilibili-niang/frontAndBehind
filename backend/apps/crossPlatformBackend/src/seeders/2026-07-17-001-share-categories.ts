/**
 * Share 业务域 - 内置 8 个分类 seed 数据
 *
 * 来源：.docs/07-17/admin网盘资源分享数据库迁移初稿.md §4.1
 * Story: 1.1-db-migration (AC #8)
 */

import { QueryInterface } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'
import { SHARE_PLATFORMS } from '../config/shareEnums'

export const SHARE_CATEGORIES = [
  { name: '电影', slug: 'movie', icon: 'Film', order: 1, description: '院线电影、网络电影、短片' },
  { name: '剧集', slug: 'tv', icon: 'VideoCamera', order: 2, description: '电视剧、网剧' },
  { name: '动漫', slug: 'anime', icon: 'Camera', order: 3, description: '日本动漫、国产动画' },
  { name: '纪录片', slug: 'documentary', icon: 'Picture', order: 4, description: '人文、自然、科技纪录片' },
  { name: '综艺', slug: 'variety', icon: 'Video', order: 5, description: '综艺、选秀、脱口秀' },
  { name: '软件', slug: 'software', icon: 'Application', order: 6, description: 'PC 软件、Mac 软件' },
  { name: '教程', slug: 'tutorial', icon: 'Reading', order: 7, description: '学习教程、课程资源' },
  { name: '其他', slug: 'other', icon: 'Box', order: 99, description: '其他资源' }
] as const

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    const now = new Date()
    const rows = SHARE_CATEGORIES.map(cat => ({
      id: uuidv4().replace(/-/g, ''),
      name: cat.name,
      slug: cat.slug,
      icon: cat.icon,
      order: cat.order,
      description: cat.description,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    }))
    await queryInterface.bulkInsert('shareCategory', rows as any)
    // 引用枚举常量，确保 SHARE_PLATFORMS 不被 tree-shake（编译期检查）
    void SHARE_PLATFORMS
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.bulkDelete('shareCategory', null, {})
  }
}