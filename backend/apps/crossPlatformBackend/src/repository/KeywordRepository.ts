/**
 * 关键词 Repository
 *
 * 提供：
 * 1. 查找或创建关键词记录
 * 2. 查询最近 N 天用过的关键词（冷却）
 * 3. 更新最后使用时间
 * 4. 更新统计字段
 * 5. 检查并禁用无效关键词
 */

import { Op, Sequelize } from 'sequelize'
import crypto from 'crypto'
import { BaseRepository } from './BaseRepository'
import Keyword from '@/schema/panCrawl/Keyword'

/** 规范化标题：去除首尾空格、合并内部空格、转小写 */
export const normalizeTitle = (title: string): string => {
  return title.trim().replace(/\s+/g, '').toLowerCase()
}

export default class KeywordRepository extends BaseRepository<Keyword> {
  constructor() {
    super(Keyword)
  }

  /** 查找或创建关键词记录 */
  async findOrCreate(keyword: string, source: string, sourceDetail?: string) {
    const normalized = normalizeTitle(keyword)
    const keywordHash = this.generateHash(normalized)

    const existing = await this.model.findOne({
      where: { keywordHash, deletedAt: null } as any
    })

    if (existing) {
      return { keyword: existing, created: false }
    }

    const created = await this.model.create({
      keyword,
      normalizedKeyword: normalized,
      keywordHash,
      source,
      sourceDetail
    } as any)

    return { keyword: created, created: true }
  }

  /** 查询最近 N 天用过的关键词（用于冷却） */
  async findRecentUsed(days: number): Promise<Set<string>> {
    const rows = await this.model.findAll({
      where: {
        lastUsedAt: { [Op.gte]: Sequelize.literal(`NOW() - INTERVAL ${days} DAY`) },
        status: 'active',
        deletedAt: null
      } as any,
      attributes: ['normalizedKeyword'],
      raw: true
    }) as Array<{ normalizedKeyword: string }>

    return new Set(rows.map(r => r.normalizedKeyword))
  }

  /** 更新最后使用时间 */
  async updateLastUsed(keywordId: string, taskId: string) {
    await this.model.update(
      {
        lastUsedAt: new Date(),
        lastTaskId: taskId,
        usedCount: Sequelize.literal('usedCount + 1')
      } as any,
      { where: { id: keywordId } as any }
    )
  }

  /** 更新统计字段（原子累加；表列名为驼峰，literal 裸 SQL 必须用真实列名） */
  async updateStats(keywordId: string, stats: {
    searchCount?: number
    successCount?: number
    linkCount?: number
    importCount?: number
  }) {
    const updates: any = {}
    if (stats.searchCount) updates.searchCount = Sequelize.literal(`searchCount + ${stats.searchCount}`)
    if (stats.successCount) updates.successCount = Sequelize.literal(`successCount + ${stats.successCount}`)
    if (stats.linkCount) updates.linkCount = Sequelize.literal(`linkCount + ${stats.linkCount}`)
    if (stats.importCount) updates.importCount = Sequelize.literal(`importCount + ${stats.importCount}`)

    await this.model.update(updates, { where: { id: keywordId } as any })
  }

  /** 检查并禁用无效关键词（成功率过低） */
  async checkAndDisable(keywordId: string) {
    const keyword = await this.findById(keywordId)
    if (!keyword) return

    const kw = keyword as any
    const successRate = kw.searchCount > 0
      ? kw.successCount / kw.searchCount
      : 0

    // 搜索次数 >= 3 且成功率 < 20% 时禁用
    if (kw.searchCount >= 3 && successRate < 0.2) {
      await this.model.update(
        {
          status: 'disabled',
          disabledReason: `成功率过低: ${(successRate * 100).toFixed(1)}%`,
          disabledAt: new Date()
        } as any,
        { where: { id: keywordId } as any }
      )
    }
  }

  /** 按规范化关键词查找 */
  async findByNormalized(normalized: string) {
    return this.model.findOne({
      where: { normalizedKeyword: normalized, deletedAt: null } as any
    })
  }

  /** 生成 hash */
  private generateHash(text: string): string {
    return crypto.createHash('sha256').update(text).digest('hex')
  }
}
