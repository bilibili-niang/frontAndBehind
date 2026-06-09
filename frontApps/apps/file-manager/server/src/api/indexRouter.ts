import { Router } from 'express';
import { indexService } from '../service/IndexService';

export const indexRouter = Router();

indexRouter.post('/start', async (req, res) => {
  try {
    const { drives } = req.body;
    if (!drives || !Array.isArray(drives)) {
      return res.status(400).json({ success: false, message: 'Invalid drives parameter' });
    }

    const status = indexService.getStatus();
    if (status.isIndexing) {
      return res.status(400).json({ success: false, message: 'Indexing already in progress' });
    }

    indexService.startIndex(drives);
    res.json({ success: true, message: 'Indexing started' });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.post('/stop', (req, res) => {
  try {
    indexService.stopIndex();
    res.json({ success: true, message: 'Indexing stopped' });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.get('/status', (req, res) => {
  try {
    const status = indexService.getStatus();
    res.json({ success: true, data: status });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.delete('/clear', async (req, res) => {
  try {
    await indexService.clearIndex();
    res.json({ success: true, message: 'Index cleared' });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.get('/stats', (req, res) => {
  try {
    const stats = indexService.getStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.get('/drives', (req, res) => {
  try {
    const drives = indexService.getAvailableDrives();
    res.json({ success: true, data: drives });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.post('/update', async (req, res) => {
  try {
    await indexService.updateIndex();
    res.json({ success: true, message: 'Index updated' });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

indexRouter.post('/load', async (req, res) => {
  try {
    await indexService.loadFromDatabase();
    res.json({ success: true, message: 'Index loaded from database' });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});
