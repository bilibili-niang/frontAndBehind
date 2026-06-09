import { Router, type IRouter } from 'express';
import { DatabaseService } from '../services/databaseService';

const router: IRouter = Router();
const dbService = new DatabaseService();

router.post('/api/dev-error-log', async (req, res) => {
  try {
    await dbService.addDevErrorLog(req.body);
    res.json({ code: 200, success: true, msg: '记录成功', data: null });
  } catch (error) {
    console.error('[DevErrorLog] Failed to save:', error);
    res.status(500).json({ code: 500, success: false, msg: '记录失败', data: null });
  }
});

router.get('/api/dev-error-logs', async (req, res) => {
  try {
    const page = parseInt(req.query.page as string, 10) || 1;
    const pageSize = parseInt(req.query.pageSize as string, 10) || 20;
    const result = await dbService.getDevErrorLogs(page, pageSize);
    res.json({
      code: 200,
      success: true,
      msg: '查询成功',
      data: {
        records: result.logs || [],
        total: result.total || 0,
        current: result.currentPage || page,
        size: pageSize
      }
    });
  } catch (error) {
    console.error('[DevErrorLog] Failed to query:', error);
    res.status(500).json({
      code: 500,
      success: false,
      msg: '查询失败',
      data: {
        records: [],
        total: 0,
        current: 1,
        size: 20
      }
    });
  }
});

router.delete('/api/dev-error-logs', async (req, res) => {
  try {
    await dbService.clearDevErrorLogs();
    res.json({ code: 200, success: true, msg: '清空成功', data: null });
  } catch (error) {
    console.error('[DevErrorLog] Failed to clear:', error);
    res.status(500).json({ code: 500, success: false, msg: '清空失败', data: null });
  }
});

export { router as devErrorLogRouter };
