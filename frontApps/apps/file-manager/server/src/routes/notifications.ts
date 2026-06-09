import { Router, type IRouter } from 'express';
import { DatabaseService } from '../services/databaseService';

const router: IRouter = Router();
const dbService = new DatabaseService();

/**
 * GET /api/notifications
 * 查询通知消息列表
 * Query: page, pageSize, isRead, category
 */
router.get('/', async (req, res) => {
  try {
    const page = parseInt(String(req.query.page || '1'), 10) || 1;
    const pageSize = parseInt(String(req.query.pageSize || '20'), 10) || 20;
    const isReadParam = req.query.isRead;
    const category = String(req.query.category || '').trim() || undefined;

    const isRead = isReadParam !== undefined ? isReadParam === 'true' || isReadParam === '1' : undefined;

    const result = await dbService.getNotificationMessages({
      page,
      pageSize,
      isRead,
      category
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error('[notifications] 查询失败:', error);
    res.status(500).json({ success: false, error: '获取通知列表失败' });
  }
});

/**
 * GET /api/notifications/unread-count
 * 获取未读通知数量
 */
router.get('/unread-count', async (_req, res) => {
  try {
    const count = await dbService.getUnreadNotificationCount();
    res.json({ success: true, unreadCount: count });
  } catch (error) {
    console.error('[notifications] 获取未读数失败:', error);
    res.status(500).json({ success: false, error: '获取未读数失败' });
  }
});

/**
 * PATCH /api/notifications/:id/read
 * 标记单条通知已读
 */
router.patch('/:id/read', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, error: '无效的通知ID' });
    }
    await dbService.markNotificationRead(id);
    res.json({ success: true });
  } catch (error) {
    console.error('[notifications] 标记已读失败:', error);
    res.status(500).json({ success: false, error: '标记已读失败' });
  }
});

/**
 * PATCH /api/notifications/read-all
 * 批量标记全部已读
 */
router.patch('/read-all', async (_req, res) => {
  try {
    await dbService.markAllNotificationsRead();
    res.json({ success: true });
  } catch (error) {
    console.error('[notifications] 批量已读失败:', error);
    res.status(500).json({ success: false, error: '批量标记已读失败' });
  }
});

/**
 * DELETE /api/notifications/read
 * 清空已读通知
 */
router.delete('/read', async (_req, res) => {
  try {
    await dbService.clearReadNotifications();
    res.json({ success: true });
  } catch (error) {
    console.error('[notifications] 清空已读失败:', error);
    res.status(500).json({ success: false, error: '清空已读通知失败' });
  }
});

export default router;