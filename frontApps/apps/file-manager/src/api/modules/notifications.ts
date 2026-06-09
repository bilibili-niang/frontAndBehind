import { request } from '../client'

export interface NotificationMessage {
  id: number
  category: string
  level: 'success' | 'warning' | 'error' | 'info'
  title: string
  summary?: string
  payload_json?: string
  is_read: boolean
  created_at: string
  updated_at?: string
}

export interface NotificationListResponse {
  success: boolean
  records: NotificationMessage[]
  total: number
  current: number
  size: number
  unreadCount: number
}

export const notificationApi = {
  /**
   * 查询通知消息列表
   */
  async getList(params: {
    page?: number
    pageSize?: number
    isRead?: boolean
    category?: string
  } = {}): Promise<NotificationListResponse> {
    return request({ path: '/api/notifications', params })
  },

  /**
   * 获取未读通知数量
   */
  async getUnreadCount(): Promise<{ success: boolean; unreadCount: number }> {
    return request({ path: '/api/notifications/unread-count' })
  },

  /**
   * 标记单条已读
   */
  async markRead(id: number): Promise<{ success: boolean }> {
    return request({ path: `/api/notifications/${id}/read`, method: 'PATCH' })
  },

  /**
   * 全部标记已读
   */
  async markAllRead(): Promise<{ success: boolean }> {
    return request({ path: '/api/notifications/read-all', method: 'PATCH' })
  },

  /**
   * 清空已读通知
   */
  async clearRead(): Promise<{ success: boolean }> {
    return request({ path: '/api/notifications/read', method: 'DELETE' })
  }
}