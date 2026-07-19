/**
 * Share 业务域 - 内置 10 个常用标签 seed 数据
 *
 * 来源：.docs/07-17/admin网盘资源分享数据库迁移初稿.md §4.2
 * Story: 1.1-db-migration (AC #8)
 */

import { QueryInterface } from 'sequelize'
import { v4 as uuidv4 } from 'uuid'

export const SHARE_TAGS = [
  { name: '高清', slug: 'hd' },
  { name: '蓝光', slug: 'bluray' },
  { name: '4K', slug: '4k' },
  { name: 'HDR', slug: 'hdr' },
  { name: '杜比视界', slug: 'dolby-vision' },
  { name: '中字', slug: 'chinese-sub' },
  { name: '无水印', slug: 'no-watermark' },
  { name: '合集', slug: 'collection' },
  { name: '网盘直链', slug: 'direct-link' },
  { name: '永久有效', slug: 'permanent' }
] as const

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    const now = new Date()
    const rows = SHARE_TAGS.map(tag => ({
      id: uuidv4().replace(/-/g, ''),
      name: tag.name,
      slug: tag.slug,
      useCount: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    }))
    await queryInterface.bulkInsert('shareTag', rows as any)
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.bulkDelete('shareTag', null, {})
  }
}