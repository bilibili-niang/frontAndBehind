import { query as dbQuery, queryOne as dbQueryOne, execute as dbExecute } from '@behind/common';

export interface NotificationMessage {
  id: number;
  category: string;
  level: 'success' | 'warning' | 'error' | 'info';
  title: string;
  summary?: string;
  payload_json?: string;
  is_read: boolean;
  created_at: string;
  updated_at?: string;
}

export interface NotificationListResult {
  records: NotificationMessage[];
  total: number;
  current: number;
  size: number;
  unreadCount: number;
}

export class NotificationRepository {

  async findMany(options: {
    page?: number;
    pageSize?: number;
    isRead?: boolean;
    category?: string;
  }): Promise<NotificationListResult> {
    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const conditions: string[] = [];
    const params: any[] = [];

    if (options.isRead !== undefined) {
      conditions.push('is_read = ?');
      params.push(options.isRead ? 1 : 0);
    }

    if (options.category) {
      conditions.push('category = ?');
      params.push(options.category);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // 查询总数
    const countRow = await dbQueryOne<any>(
      `SELECT COUNT(*) AS total FROM notification_messages ${whereClause}`,
      params,
      { poolName: 'default' }
    );
    const total = Number(countRow?.total || 0);

    // 查询未读数（独立查询）
    const unreadRow = await dbQueryOne<any>(
      `SELECT COUNT(*) AS unread_count FROM notification_messages WHERE is_read = 0`,
      [],
      { poolName: 'default' }
    );
    const unreadCount = Number(unreadRow?.unread_count || 0);

    // 查询分页数据
    const rows = await dbQuery<any>(
      `SELECT id, category, level, title, summary, payload_json,
              is_read, created_at, updated_at
       FROM notification_messages
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
      { poolName: 'default' }
    );

    return {
      records: rows.map(this.mapRowToNotification),
      total,
      current: page,
      size: pageSize,
      unreadCount
    };
  }

  async getUnreadCount(): Promise<number> {
    const row = await dbQueryOne<any>(
      `SELECT COUNT(*) AS count FROM notification_messages WHERE is_read = 0`,
      [],
      { poolName: 'default' }
    );
    return Number(row?.count || 0);
  }

  async markAsRead(id: number): Promise<void> {
    await dbExecute(
      `UPDATE notification_messages SET is_read = 1, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [id],
      { poolName: 'default' }
    );
  }

  async markAllAsRead(): Promise<void> {
    await dbExecute(
      `UPDATE notification_messages SET is_read = 1, updated_at = CURRENT_TIMESTAMP
       WHERE is_read = 0`,
      [],
      { poolName: 'default' }
    );
  }

  async clearRead(): Promise<void> {
    await dbExecute(
      `DELETE FROM notification_messages WHERE is_read = 1`,
      [],
      { poolName: 'default' }
    );
  }

  async create(message: {
    category: string;
    level?: 'success' | 'warning' | 'error' | 'info';
    title: string;
    summary?: string;
    payload_json?: any;
  }): Promise<number> {
    const result = await dbExecute(
      `INSERT INTO notification_messages (category, level, title, summary, payload_json)
       VALUES (?, ?, ?, ?, ?)`,
      [
        message.category,
        message.level || 'info',
        message.title,
        message.summary || null,
        message.payload_json ? JSON.stringify(message.payload_json) : null
      ],
      { poolName: 'default' }
    );

    return Number(result.insertId);
  }

  private mapRowToNotification(row: any): NotificationMessage {
    return {
      id: Number(row.id),
      category: String(row.category),
      level: String(row.level) as any,
      title: String(row.title),
      summary: row.summary ? String(row.summary) : undefined,
      payload_json: row.payload_json ? String(row.payload_json) : undefined,
      is_read: Boolean(Number(row.is_read)),
      created_at: String(row.created_at),
      updated_at: row.updated_at ? String(row.updated_at) : undefined
    };
  }
}
