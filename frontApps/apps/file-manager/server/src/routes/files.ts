import { Router, type IRouter } from 'express';
import { FileService } from '../services/fileService';
import { DatabaseService } from '../services/databaseService';
import { ConfigService } from '../services/configService';
import { NotificationService } from '../services/notificationService';
import fs from 'fs';
import path from 'path';
import { getAvailableDrives } from '../utils/drives';
import { DirectoryTreeCache } from '../utils/directoryTreeCache';
import { toClientError } from '../file-ops/infra/http-error-mapper';
import { normalizeAndResolvePath } from '../file-ops/infra/path-policy';
import { runWithConcurrency } from '../file-ops/infra/concurrency-pool';
import { getServerDataDir } from '../services/storagePaths';
import {
  getDirectoryTreeStats,
  hasNegativeCache,
  markDirectoryTreeCacheHit,
  markDirectoryTreeCacheMiss,
  markDirectoryTreeNegativeHit,
  setNegativeCache
} from '../file-ops/infra/directory-tree-runtime';

const router: IRouter = Router();
const fileService = FileService.getInstance();
const dbService = new DatabaseService();
const configService = new ConfigService();
const notificationService = NotificationService.getInstance();
const directoryTreeCache = new DirectoryTreeCache(30000, 300);

const BATCH_CONCURRENCY = Number(process.env.FILE_OPS_BATCH_CONCURRENCY || 6);

// 获取可用驱动器列表
router.get('/drives', async (req, res) => {
  try {
    const drives = getAvailableDrives();
    console.log('[Files] Detected drives:', drives);
    res.json({ success: true, drives });
  } catch (error) {
    console.error('Get drives error:', error);
    res.status(500).json({ success: false, error: 'Failed to get drives' });
  }
});

// 获取目录树节点（懒加载）
router.get('/directory-tree', async (req, res) => {
  const startedAt = Date.now();
  try {
    const parent = String(req.query.parent || '').trim();
    const cacheKey = parent || '__ROOT__';
    if (hasNegativeCache(cacheKey)) {
      markDirectoryTreeNegativeHit();
      return res.status(404).json({ success: false, error: '目录不存在或无权限访问', code: 'FILE_NOT_FOUND' });
    }
    const cachedNodes = directoryTreeCache.get<any[]>(cacheKey);
    if (cachedNodes) {
      markDirectoryTreeCacheHit();
      const durationMs = Date.now() - startedAt;
      const stats = getDirectoryTreeStats();
      res.setHeader('Cache-Control', 'private, max-age=20');
      console.log('[files/directory-tree]', {
        parent: parent || '<root>',
        nodes: cachedNodes.length,
        fromCache: true,
        cacheHit: stats.cacheHit,
        cacheMiss: stats.cacheMiss,
        negativeHit: stats.negativeHit,
        durationMs
      });
      return res.json({ success: true, nodes: cachedNodes, fromCache: true });
    }

    markDirectoryTreeCacheMiss();

    if (!parent) {
      const drives = getAvailableDrives();
      const nodes = drives.map((drive) => ({
        label: drive,
        value: drive,
        path: drive,
        isLeaf: false
      }));
      directoryTreeCache.set(cacheKey, nodes);
      const durationMs = Date.now() - startedAt;
      const stats = getDirectoryTreeStats();
      res.setHeader('Cache-Control', 'private, max-age=20');
      console.log('[files/directory-tree]', {
        parent: '<root>',
        nodes: nodes.length,
        fromCache: false,
        cacheHit: stats.cacheHit,
        cacheMiss: stats.cacheMiss,
        negativeHit: stats.negativeHit,
        durationMs
      });
      return res.json({ success: true, nodes });
    }

    const normalizedParent = parent.length === 2 && parent[1] === ':' ? `${parent}\\` : normalizeAndResolvePath(parent);
    const directories = await fileService.listDirectories(normalizedParent);
    const nodes = directories
      .map((entry) => ({
        label: entry.name,
        value: entry.fullPath,
        path: entry.fullPath,
        isLeaf: false
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
      .slice(0, 300);

    directoryTreeCache.set(cacheKey, nodes);

    const durationMs = Date.now() - startedAt;
    const stats = getDirectoryTreeStats();
    res.setHeader('Cache-Control', 'private, max-age=20');
    console.log('[files/directory-tree]', {
      parent: normalizedParent,
      nodes: nodes.length,
      fromCache: false,
      cacheHit: stats.cacheHit,
      cacheMiss: stats.cacheMiss,
      negativeHit: stats.negativeHit,
      durationMs
    });

    res.json({ success: true, nodes });
  } catch (error) {
    console.error('Get directory tree error:', error);
    const parent = String(req.query.parent || '').trim();
    const cacheKey = parent || '__ROOT__';
    const mapped = toClientError(error);
    if (mapped.status === 404 || mapped.status === 403) {
      setNegativeCache(cacheKey);
    }
    res.status(mapped.status).json({ success: false, error: mapped.message, code: mapped.code });
  }
});

// 搜索历史相关路由（必须在 /search 之前定义）
// 获取搜索历史
router.get('/search/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const history = await dbService.getSearchHistory(limit);
    res.json({ success: true, history });
  } catch (error) {
    console.error('Get search history error:', error);
    res.status(500).json({ success: false, error: 'Failed to get search history' });
  }
});

// 保存搜索历史
router.post('/search/history', async (req, res) => {
  try {
    const { query, searchType } = req.body;
    if (!query) {
      return res.status(400).json({ success: false, error: 'Query is required' });
    }
    await dbService.saveSearchHistory(query, searchType || 'filename', 0);
    res.json({ success: true });
  } catch (error) {
    console.error('Save search history error:', error);
    res.status(500).json({ success: false, error: 'Failed to save search history' });
  }
});

// 删除搜索历史
router.delete('/search/history/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await dbService.deleteSearchHistory(parseInt(id));
    res.json({ success: true });
  } catch (error) {
    console.error('Delete search history error:', error);
    res.status(500).json({ success: false, error: 'Failed to delete search history' });
  }
});

// 搜索文件
router.get('/search', async (req, res) => {
  try {
    const {
      query,
      page = '1',
      pageSize = '50',
      fileType,
      extensions,
      minSize,
      maxSize,
      sizeEq,
      directoryPaths,
      directoryKeyword,
      excludeDirectoryPaths
    } = req.query;

    // 如果没有搜索关键词，但有其他筛选条件，使用空字符串作为查询
    const searchQuery = query && typeof query === 'string' ? query : '';
    
    console.log('[FileSearch] Search request:', { query: searchQuery, page, pageSize, fileType });

    const options: any = {};
    if (fileType) options.fileType = fileType as string;
    if (extensions) {
      const parsedExtensions = (Array.isArray(extensions) ? extensions : [extensions])
        .map((item) => String(item).trim().toLowerCase().replace(/^\./, ''))
        .filter(Boolean);
      if (parsedExtensions.length > 0) {
        options.extensions = Array.from(new Set(parsedExtensions));
      }
    }
    if (minSize) options.minSize = parseInt(minSize as string) * 1024 * 1024; // 转换为字节
    if (maxSize) options.maxSize = parseInt(maxSize as string) * 1024 * 1024; // 转换为字节
    if (sizeEq) options.sizeEq = parseInt(sizeEq as string) * 1024 * 1024; // 转换为字节
    if (directoryPaths) {
      const parsed = (Array.isArray(directoryPaths) ? directoryPaths : [directoryPaths])
        .map((item) => String(item).trim())
        .filter(Boolean);
      if (parsed.length > 0) {
        options.directoryPaths = parsed;
      }
    }
    if (directoryKeyword) {
      options.directoryKeyword = String(directoryKeyword).trim();
    }

    if (excludeDirectoryPaths) {
      const parsedExcluded = (Array.isArray(excludeDirectoryPaths) ? excludeDirectoryPaths : [excludeDirectoryPaths])
        .map((item) => String(item).trim())
        .filter(Boolean);
      if (parsedExcluded.length > 0) {
        options.excludeDirectoryPaths = parsedExcluded;
      }
    }

    const appConfig = await configService.loadConfig();
    const recycleBinPath = String(appConfig?.paths?.recycleBinPath || '').trim();
    if (recycleBinPath) {
      const mergedExcluded = Array.isArray(options.excludeDirectoryPaths)
        ? options.excludeDirectoryPaths
        : [];
      options.excludeDirectoryPaths = Array.from(new Set([...mergedExcluded, recycleBinPath]));
    }

    const result = await fileService.searchFiles(
      searchQuery,
      parseInt(page as string),
      parseInt(pageSize as string),
      options
    );
    
    console.log('[FileSearch] Search result:', { total: result.total, page: result.page });

    // 保存搜索历史（只在第一页且有搜索关键词时保存）
    if (searchQuery && parseInt(page as string) === 1) {
      console.log('[FileSearch] Saving search history:', { query: searchQuery, total: result.total });
      dbService.saveSearchHistory(searchQuery, 'filename', result.total || 0).catch((err: any) => {
        console.error('[FileSearch] Failed to save search history:', err);
      });
    } else {
      console.log('[FileSearch] Not saving history (no query or not page 1):', { query: searchQuery, page });
    }

    res.json({
      code: 200,
      data: {
        records: result.files || [],
        total: result.total || 0,
        current: parseInt(page as string),
        size: parseInt(pageSize as string)
      }
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

// 搜索文件内容
router.get('/search-content', async (req, res) => {
  try {
    const { keyword, page = '1', pageSize = '50' } = req.query;

    if (!keyword || typeof keyword !== 'string') {
      return res.status(400).json({ error: 'Keyword parameter is required' });
    }

    const result = await fileService.searchFileContent(
      keyword,
      parseInt(page as string),
      parseInt(pageSize as string)
    );

    // 保存搜索历史（只在第一页时保存）
    if (parseInt(page as string) === 1) {
      dbService.saveSearchHistory(keyword, 'content', result.results?.length || 0).catch((err: any) => {
        console.error('Failed to save search history:', err);
      });
    }

    res.json(result);
  } catch (error) {
    console.error('Search content error:', error);
    res.status(500).json({ error: 'Failed to search file content' });
  }
});

// 获取内容索引统计
router.get('/content-stats', async (req, res) => {
  try {
    const stats = await fileService.getContentIndexStats();
    res.json(stats);
  } catch (error) {
    console.error('Content stats error:', error);
    res.status(500).json({ error: 'Failed to get content index stats' });
  }
});

// 按分类获取文件（支持路径参数和查询参数）
router.get('/category/:category?', async (req, res) => {
  try {
    // 优先从路径参数获取，否则从查询参数获取
    const category = req.params.category || (req.query.category as string);
    const { page = '1', pageSize = '50', directoryPaths, directoryKeyword } = req.query;

    if (!category) {
      return res.status(400).json({ error: 'Category parameter is required' });
    }

    const dirs = directoryPaths
      ? (Array.isArray(directoryPaths) ? directoryPaths : [directoryPaths])
        .map((item) => String(item).trim())
        .filter(Boolean)
      : undefined;

    const appConfig = await configService.loadConfig();
    const recycleBinPath = String(appConfig?.paths?.recycleBinPath || '').trim();
    const excludeDirectoryPaths = recycleBinPath ? [recycleBinPath] : undefined;

    const result = await fileService.getFilesByCategory(
      category,
      parseInt(page as string),
      parseInt(pageSize as string),
      dirs,
      directoryKeyword ? String(directoryKeyword).trim() : undefined,
      excludeDirectoryPaths
    );

    res.json({
      code: 200,
      data: {
        records: result.files || [],
        total: result.total || 0,
        current: parseInt(page as string),
        size: parseInt(pageSize as string)
      }
    });
  } catch (error) {
    console.error('Category error:', error);
    res.status(500).json({ error: 'Failed to get files by category' });
  }
});

router.get('/directories', async (req, res) => {
  try {
    const { keyword = '', limit = '100' } = req.query;
    const directories = await fileService.getDirectorySuggestions(
      String(keyword || ''),
      parseInt(String(limit), 10) || 100
    );
    res.json({ success: true, directories });
  } catch (error) {
    console.error('Get directory suggestions error:', error);
    res.status(500).json({ success: false, error: 'Failed to get directory suggestions' });
  }
});

// 获取文件统计
router.get('/counts', async (req, res) => {
  try {
    const counts = await fileService.getFileCounts();
    res.json(counts);
  } catch (error) {
    console.error('Counts error:', error);
    res.status(500).json({ error: 'Failed to get file counts' });
  }
});

// 开始索引 - 立即返回，在后台运行
router.post('/index/start', async (req, res) => {
  try {
    const { drives, paths } = req.body;
    const targetPaths = Array.isArray(paths) && paths.length > 0 ? paths : drives;

    if (!targetPaths || !Array.isArray(targetPaths) || targetPaths.length === 0) {
      return res.status(400).json({ error: 'Paths array is required' });
    }
    
    // 立即返回，不等待索引完成
    res.json({ success: true, message: 'Indexing started' });
    
    // 在后台启动索引
    fileService.startIndexing(targetPaths).catch(error => {
      console.error('Background indexing error:', error);
    });
  } catch (error) {
    console.error('Start index error:', error);
    res.status(500).json({ error: 'Failed to start indexing' });
  }
});

// 停止索引
router.post('/index/stop', async (req, res) => {
  try {
    await fileService.stopIndexing();
    res.json({ success: true, message: 'Indexing stopped' });
  } catch (error) {
    console.error('Stop index error:', error);
    res.status(500).json({ error: 'Failed to stop indexing' });
  }
});

// 获取索引进度
router.get('/index/progress', async (req, res) => {
  try {
    const progress = await fileService.getIndexingProgress();
    res.json(progress);
  } catch (error) {
    console.error('Progress error:', error);
    res.status(500).json({ error: 'Failed to get indexing progress' });
  }
});

// 打开文件
router.post('/open', async (req, res) => {
  try {
    const { filePath } = req.body;
    
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const content = await fileService.openFile(filePath);
    res.json({ success: true, content });
  } catch (error: unknown) {
    console.error('Open file error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to open file', code: mapped.code });
  }
});

// 读取文件内容（用于预览）
router.get('/content', async (req, res) => {
  try {
    const filePath = req.query.path as string;

    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const stats = await fileService.statFile(filePath);
    const content = await fileService.openFile(filePath);
    res.json({ success: true, content, size: stats.size });
  } catch (error: unknown) {
    console.error('Read file content error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to read file content', code: mapped.code });
  }
});

// 解析 docx 文件
router.post('/parse-docx', async (req, res) => {
  try {
    const { filePath } = req.body;
    
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const result = await fileService.parseDocx(filePath);
    res.json({ success: true, html: result.html, text: result.text });
  } catch (error: unknown) {
    console.error('Parse docx error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to parse docx file', code: mapped.code });
  }
});

// 保存文件
router.post('/save', async (req, res) => {
  try {
    const { filePath, content } = req.body;
    
    if (!filePath || content === undefined) {
      return res.status(400).json({ error: 'File path and content are required' });
    }

    await fileService.saveFile(filePath, content);
    res.json({ success: true, message: 'File saved' });
  } catch (error: unknown) {
    console.error('Save file error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to save file', code: mapped.code });
  }
});

// 获取图片文件（用于预览）
router.post('/image', async (req, res) => {
  try {
    const { filePath } = req.body;
    
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const imageBuffer = await fileService.getImageBuffer(filePath);
    
    // 根据文件扩展名设置 Content-Type
    const ext = filePath.split('.').pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'bmp': 'image/bmp',
      'webp': 'image/webp',
      'svg': 'image/svg+xml'
    };
    
    const contentType = mimeTypes[ext || ''] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.send(imageBuffer);
  } catch (error: unknown) {
    console.error('Get image error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to get image', code: mapped.code });
  }
});

// 用系统默认程序打开文件
router.post('/open-system', async (req, res) => {
  try {
    const { filePath } = req.body;
    
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    await fileService.openWithSystem(filePath);
    res.json({ success: true, message: 'File opened with system default' });
  } catch (error: unknown) {
    console.error('Open with system error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to open file', code: mapped.code });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    if (!id) {
      return res.status(400).json({ success: false, error: 'Invalid id' });
    }

    const appConfig = await configService.loadConfig();
    const recycleBinPath = String(appConfig?.paths?.recycleBinPath || '').trim();

    if (!recycleBinPath) {
      return res.status(400).json({ success: false, error: '请先在设置中配置垃圾桶目录' });
    }

    await fileService.moveFileToRecycleBinById(id, recycleBinPath);
    res.json({ success: true, message: '文件已移入垃圾桶' });
  } catch (error) {
    console.error('Delete file index error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ success: false, error: mapped.message, code: mapped.code });
  }
});

router.post('/batch/move', async (req, res) => {
  const startedAt = Date.now();
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((item: any) => parseInt(String(item), 10)).filter((id: number) => id > 0) : [];
    const targetDirectory = String(req.body?.targetDirectory || '').trim();

    if (ids.length === 0) {
      return res.status(400).json({ success: false, error: 'ids 不能为空' });
    }
    if (!targetDirectory) {
      return res.status(400).json({ success: false, error: 'targetDirectory 不能为空' });
    }

    let movedCount = 0;
    const errors: Array<{ id: number; error: string; code?: string; stage?: 'file_operation' }> = [];

    await runWithConcurrency<number>(ids, BATCH_CONCURRENCY, async (id) => {
      try {
        await fileService.moveFileByIdToDirectory(id, targetDirectory);
        movedCount += 1;
      } catch (error: unknown) {
        const mapped = toClientError(error);
        errors.push({ id, error: mapped.message || '移动失败', code: mapped.code, stage: 'file_operation' });
      }
    });

    const durationMs = Date.now() - startedAt;
    const errorByCode = errors.reduce<Record<string, number>>((acc, item) => {
      const key = item.code || 'UNKNOWN';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const errorByStage = errors.reduce<Record<string, number>>((acc, item) => {
      const key = item.stage || 'unknown';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    console.log('[files/batch-move]', {
      idsCount: ids.length,
      successCount: movedCount,
      failedCount: errors.length,
      errorByCode,
      errorByStage,
      durationMs
    });

    res.json({
      success: errors.length === 0,
      movedCount,
      successCount: movedCount,
      failedCount: errors.length,
      errorByCode,
      errorByStage,
      errors,
      durationMs
    });

    // 写入通知
    notificationService.notifyBatchTaskResult(
      'batch_move',
      movedCount,
      errors.length,
      errorByCode,
      errors,
      durationMs,
      `目标目录：${targetDirectory}`
    ).catch((err) => console.error('[files/batch-move] 通知写入失败:', err));
  } catch (error) {
    console.error('Batch move error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ success: false, error: mapped.message, code: mapped.code });
  }
});

router.post('/batch/delete', async (req, res) => {
  const startedAt = Date.now();
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((item: any) => parseInt(String(item), 10)).filter((id: number) => id > 0) : [];
    if (ids.length === 0) {
      return res.status(400).json({ success: false, error: 'ids 不能为空' });
    }

    const appConfig = await configService.loadConfig();
    const recycleBinPath = String(appConfig?.paths?.recycleBinPath || '').trim();
    if (!recycleBinPath) {
      return res.status(400).json({ success: false, error: '请先在设置中配置垃圾桶目录' });
    }

    let deletedCount = 0;
    const errors: Array<{ id: number; error: string; code?: string; stage?: 'file_operation' }> = [];

    await runWithConcurrency<number>(ids, BATCH_CONCURRENCY, async (id) => {
      try {
        await fileService.moveFileToRecycleBinById(id, recycleBinPath);
        deletedCount += 1;
      } catch (error: unknown) {
        const mapped = toClientError(error);
        errors.push({ id, error: mapped.message || '删除失败', code: mapped.code, stage: 'file_operation' });
      }
    });

    const durationMs = Date.now() - startedAt;
    const errorByCode = errors.reduce<Record<string, number>>((acc, item) => {
      const key = item.code || 'UNKNOWN';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    const errorByStage = errors.reduce<Record<string, number>>((acc, item) => {
      const key = item.stage || 'unknown';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
    console.log('[files/batch-delete]', {
      idsCount: ids.length,
      successCount: deletedCount,
      failedCount: errors.length,
      errorByCode,
      errorByStage,
      durationMs
    });

    res.json({
      success: errors.length === 0,
      deletedCount,
      successCount: deletedCount,
      failedCount: errors.length,
      errorByCode,
      errorByStage,
      errors,
      durationMs
    });

    // 写入通知
    notificationService.notifyBatchTaskResult(
      'batch_delete',
      deletedCount,
      errors.length,
      errorByCode,
      errors,
      durationMs,
      `回收站目录：${recycleBinPath}`
    ).catch((err) => console.error('[files/batch-delete] 通知写入失败:', err));
  } catch (error) {
    console.error('Batch delete error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ success: false, error: mapped.message, code: mapped.code });
  }
});

router.post('/dedup/analyze', async (_req, res) => {
  try {
    const files = await dbService.getAllFilesForDedup();
    const grouped = new Map<string, Array<{ id: number; name: string; path: string; size: number; hash: string; modified_time: string; created_time: string }>>();

    files.forEach((file) => {
      if (!file.hash || file.size <= 0) return;
      const key = `${file.size}__${file.hash}`;
      const list = grouped.get(key) || [];
      list.push(file);
      grouped.set(key, list);
    });

    const groups = Array.from(grouped.entries())
      .filter(([, list]) => list.length > 1)
      .map(([groupHash, list]) => {
        const sorted = [...list].sort((a, b) => String(b.modified_time || '').localeCompare(String(a.modified_time || '')));
        const keeper = sorted[0];
        const reclaimableBytes = sorted.slice(1).reduce((acc, item) => acc + Number(item.size || 0), 0);
        return {
          groupHash,
          fileCount: sorted.length,
          reclaimableBytes,
          keeperId: keeper.id,
          files: sorted.map((item) => ({
            id: item.id,
            name: item.name,
            path: item.path,
            size: item.size,
            hash: item.hash
          }))
        };
      });

    const summary = {
      groupCount: groups.length,
      duplicateFileCount: groups.reduce((acc, group) => acc + Math.max(0, group.fileCount - 1), 0),
      reclaimableBytes: groups.reduce((acc, group) => acc + group.reclaimableBytes, 0)
    };

    res.json({ success: true, groups, summary });
  } catch (error) {
    console.error('Dedup analyze error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ success: false, error: mapped.message, code: mapped.code });
  }
});

router.post('/dedup/execute', async (req, res) => {
  const startedAt = Date.now();
  try {
    const dedupGroups = Array.isArray(req.body?.groups) ? req.body.groups : [];
    if (dedupGroups.length === 0) {
      return res.status(400).json({ success: false, error: 'groups 不能为空' });
    }

    const appConfig = await configService.loadConfig();
    const recycleBinPath = String(appConfig?.paths?.recycleBinPath || '').trim();
    if (!recycleBinPath) {
      return res.status(400).json({ success: false, error: '请先在设置中配置垃圾桶目录' });
    }

    const removeIds = dedupGroups.flatMap((group: any) => Array.isArray(group.removeIds) ? group.removeIds : [])
      .map((id: any) => parseInt(String(id), 10))
      .filter((id: number) => id > 0);

    let successCount = 0;
    const errors: Array<{ id: number; code?: string; stage?: 'file_operation'; message: string }> = [];

    await runWithConcurrency<number>(Array.from(new Set(removeIds)), BATCH_CONCURRENCY, async (id) => {
      try {
        await fileService.moveFileToRecycleBinById(id, recycleBinPath);
        successCount += 1;
      } catch (error: unknown) {
        const mapped = toClientError(error);
        errors.push({ id, code: mapped.code, stage: 'file_operation', message: mapped.message || '去重移除失败' });
      }
    });

    const failedCount = errors.length;
    const durationMs = Date.now() - startedAt;
    const errorByCode = errors.reduce<Record<string, number>>((acc, item) => {
      const key = item.code || 'UNKNOWN';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    res.json({ success: failedCount === 0, successCount, failedCount, errorByCode, errors, durationMs });

    notificationService.notifyBatchTaskResult(
      'dedup_execute',
      successCount,
      failedCount,
      errorByCode,
      errors.map((item) => ({ id: item.id, error: item.message, code: item.code, stage: item.stage })),
      durationMs,
      `垃圾桶目录：${recycleBinPath}`
    ).catch((err) => console.error('[files/dedup-execute] 通知写入失败:', err));
  } catch (error) {
    console.error('Dedup execute error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ success: false, error: mapped.message, code: mapped.code });
  }
});

// 清除所有索引数据（仅清除，不自动扫描）
router.post('/clear-index', async (req, res) => {
  try {
    await fileService.clearAllData();
    res.json({ success: true, message: '索引数据已清除' });
  } catch (error: unknown) {
    console.error('Clear index error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || '清除索引失败', code: mapped.code });
  }
});

// 媒体文件流服务（用于播放本地音视频）
router.get('/media', async (req, res) => {
  try {
    const rawQueryPath = req.query.path as string;

    if (!rawQueryPath) {
      return res.status(400).json({ error: 'File path is required' });
    }

    const normalizePath = (value: string): string => {
      return String(value || '')
        .trim()
        .replace(/^"|"$/g, '')
        .replace(/\//g, path.sep);
    };

    const tryDecode = (value: string): string => {
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    };

    const candidates = Array.from(new Set([
      normalizePath(rawQueryPath),
      normalizePath(tryDecode(rawQueryPath)),
      normalizePath(tryDecode(tryDecode(rawQueryPath)))
    ])).filter(Boolean);

    const resolvedFilePath = await fileService.findFirstExistingPath(candidates);

    // 检查文件是否存在
    if (!resolvedFilePath) {
      console.warn('[files/media] file not found', {
        rawQueryPath,
        candidates
      });
      return res.status(404).json({ error: 'File not found' });
    }

    const stat = await fileService.statFile(resolvedFilePath);
    const fileSize = stat.size;
    const ext = path.extname(resolvedFilePath).toLowerCase();

    // 设置 MIME 类型
    const mimeTypes: Record<string, string> = {
      '.mp4': 'video/mp4',
      '.avi': 'video/x-msvideo',
      '.mkv': 'video/x-matroska',
      '.mov': 'video/quicktime',
      '.wmv': 'video/x-ms-wmv',
      '.flv': 'video/x-flv',
      '.webm': 'video/webm',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.flac': 'audio/flac',
      '.aac': 'audio/aac',
      '.ogg': 'audio/ogg',
      '.wma': 'audio/x-ms-wma',
      '.m4a': 'audio/mp4',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.bmp': 'image/bmp',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon'
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';

    // 处理范围请求（支持视频拖动）
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const chunksize = end - start + 1;

      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType
      });

      const stream = fs.createReadStream(resolvedFilePath, { start, end });
      
      // 处理流错误
      stream.on('error', (err) => {
        console.error('[files/media] stream error (range):', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read file stream' });
        }
        res.end();
      });
      
      // 处理客户端断开连接
      req.on('close', () => {
        stream.destroy();
      });
      
      stream.pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      });

      const stream = fs.createReadStream(resolvedFilePath);
      
      // 处理流错误
      stream.on('error', (err) => {
        console.error('[files/media] stream error:', err);
        if (!res.headersSent) {
          res.status(500).json({ error: 'Failed to read file stream' });
        }
        res.end();
      });
      
      // 处理客户端断开连接
      req.on('close', () => {
        stream.destroy();
      });
      
      stream.pipe(res);
    }
  } catch (error) {
    console.error('Media stream error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
  }
});

// 获取文件打开方式配置列表
router.get('/open-configs', async (req, res) => {
  try {
    const configs = await fileService.getFileOpenConfigs();
    res.json({ success: true, configs });
  } catch (error: unknown) {
    console.error('Get open configs error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to get file open configs', code: mapped.code });
  }
});

// 获取单个文件类型的打开方式配置
router.get('/open-config/:extension', async (req, res) => {
  try {
    const { extension } = req.params;
    const config = await fileService.getFileOpenConfig(extension);
    res.json({ success: true, config });
  } catch (error: unknown) {
    console.error('Get open config error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to get file open config', code: mapped.code });
  }
});

// 保存文件打开方式配置
router.post('/open-config', async (req, res) => {
  try {
    const { extension, openMethod, internalViewer } = req.body;

    if (!extension || !openMethod) {
      return res.status(400).json({ error: 'Extension and openMethod are required' });
    }

    await fileService.saveFileOpenConfig(extension, openMethod, internalViewer);
    res.json({ success: true, message: 'Config saved' });
  } catch (error: unknown) {
    console.error('Save open config error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to save file open config', code: mapped.code });
  }
});

// 删除文件打开方式配置
router.delete('/open-config/:extension', async (req, res) => {
  try {
    const { extension } = req.params;
    await fileService.deleteFileOpenConfig(extension);
    res.json({ success: true, message: 'Config deleted' });
  } catch (error: unknown) {
    console.error('Delete open config error:', error);
    const mapped = toClientError(error);
    res.status(mapped.status).json({ error: mapped.message || 'Failed to delete file open config', code: mapped.code });
  }
});

export { router as fileRouter };
