import NotificationMessageModel from '../../schema/notificationMessage'
import { BaseSequelizeRepository, type PaginatedResult, type PaginationParams } from './base.repository'
import type { PageRequest, PageResult } from '../../types/pagination'

export interface NotificationMessage {
  id: bigint
  category: string
  level: string
  title: string
  summary: string | null
  payloadJson: string | null
  isRead: boolean
  createdAt: Date
  updatedAt: Date
}

export interface NotificationListResult extends PaginatedResult<NotificationMessageModel> {
  unreadCount: number
}

export class NotificationMessageSequelizeRepository extends BaseSequelizeRepository<NotificationMessageModel> {
  constructor() {
    super(NotificationMessageModel)
  }

  async findMany(
    params?: PaginationParams,
    filters?: {
      isRead?: boolean
      category?: string
    }
  ): Promise<NotificationListResult> {
    const where: any = {}
    if (filters?.isRead !== undefined) {
      where.isRead = filters.isRead
    }
    if (filters?.category) {
      where.category = filters.category
    }

    const result = await this.paginate({
      where,
      order: [['createdAt', 'desc']]
    }, params)

    const unreadCount = await this.getUnreadCount()

    return {
      ...result,
      unreadCount
    }
  }

  async findPage(
    req: PageRequest,
    filters?: { isRead?: boolean; category?: string }
  ): Promise<PageResult<NotificationMessageModel> & { unreadCount: number }> {
    const where: any = {}
    if (filters?.isRead !== undefined) where.isRead = filters.isRead
    if (filters?.category) where.category = filters.category

    const result = await this.pageQuery(
      {
        where,
        defaultOrder: [['createdAt', 'DESC']],
        searchFields: ['title', 'summary', 'category'],
      },
      req,
    )

    const unreadCount = await this.getUnreadCount()
    return { ...result, unreadCount }
  }

  async getUnreadCount(): Promise<number> {
    return this.model.count({
      where: { isRead: false }
    })
  }

  async markAsRead(id: bigint): Promise<void> {
    await this.model.update({ isRead: true }, { where: { id } })
  }

  async markAllAsRead(): Promise<void> {
    await this.model.update({ isRead: true }, { where: { isRead: false } })
  }

  async clearRead(): Promise<void> {
    await this.model.destroy({ where: { isRead: true } })
  }

  async create(data: {
    category: string
    level?: string
    title: string
    summary?: string
    payload_json?: any
  }): Promise<NotificationMessageModel> {
    return this.model.create({
      category: data.category,
      level: data.level || 'info',
      title: data.title,
      summary: data.summary || null,
      payloadJson: data.payload_json ? JSON.stringify(data.payload_json) : null,
      isRead: false
    })
  }
}

export const notificationMessageSequelizeRepo = new NotificationMessageSequelizeRepository()
