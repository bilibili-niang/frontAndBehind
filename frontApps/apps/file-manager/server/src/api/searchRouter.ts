import { Router } from 'express';
import { searchService } from '../service/SearchService';

export const searchRouter = Router();

searchRouter.get('/', (req, res) => {
  try {
    const { q, limit, offset, sortBy, sortOrder, ext } = req.query;

    const options = {
      limit: limit ? parseInt(limit as string) : 50,
      offset: offset ? parseInt(offset as string) : 0,
      sortBy: sortBy as 'name' | 'size' | 'modifiedTime',
      sortOrder: sortOrder as 'asc' | 'desc',
      extensions: ext ? (ext as string).split(',') : undefined
    };

    const result = searchService.search(q as string || '', options);
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

searchRouter.get('/suggest', (req, res) => {
  try {
    const { q } = req.query;
    const result = searchService.search(q as string || '', { limit: 10 });
    const suggestions = result.data.map(f => f.name);
    res.json({ success: true, data: suggestions });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

searchRouter.get('/stats', (req, res) => {
  try {
    const stats = searchService.getStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});

searchRouter.get('/extensions', (req, res) => {
  try {
    const stats = searchService.getStats();
    const extensions = Object.keys(stats.extensionStats);
    res.json({ success: true, data: extensions });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
});
