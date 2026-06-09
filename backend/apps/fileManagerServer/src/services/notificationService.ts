import { notificationMessageSequelizeRepo } from '../repository/sequelize'
import {
  NotificationMessage,
  NotificationListResult
} from '../repository/sequelize/notificationMessage.repository'
import type { PageRequest } from '../types/pagination'
import { publishNotification } from '../utils/notificationBus'

export class NotificationService {
  private repo = notificationMessageSequelizeRepo

  constructor() {
  }

  async getNotifications(options: {
    page?: number
    pageSize?: number
    isRead?: boolean
    category?: string
  }): Promise<NotificationListResult> {
    return this.repo.findMany(options, options)
  }

  async getNotificationPage(req: PageRequest, filters?: {
    isRead?: boolean
    category?: string
  }): Promise<ReturnType<typeof notificationMessageSequelizeRepo.findPage>> {
    return this.repo.findPage(req, filters)
  }

  async getUnreadCount(): Promise<number> {
    return this.repo.getUnreadCount()
  }

  async markAsRead(id: number): Promise<void> {
    await this.repo.markAsRead(BigInt(id))
    const unreadCount = await this.repo.getUnreadCount()
    publishNotification({ unreadCount, event: 'read', timestamp: Date.now() })
  }

  async markAllAsRead(): Promise<void> {
    await this.repo.markAllAsRead()
    publishNotification({ unreadCount: 0, event: 'read-all', timestamp: Date.now() })
  }

  async clearRead(): Promise<void> {
    await this.repo.clearRead()
    const unreadCount = await this.repo.getUnreadCount()
    publishNotification({ unreadCount, event: 'cleared', timestamp: Date.now() })
  }

  async addNotification(message: {
    category: string
    level?: 'success' | 'warning' | 'error' | 'info'
    title: string
    summary?: string
    payload_json?: any
  }): Promise<number> {
    const result = await this.repo.create(message)
    // 创建通知后未读数 +1
    const unreadCount = await this.repo.getUnreadCount()
    publishNotification({ unreadCount, event: 'created', timestamp: Date.now() })
    return Number(result.id)
  }
}
