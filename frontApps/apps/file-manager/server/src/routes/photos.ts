import { Router, type IRouter } from 'express';
import { photoService } from '../services/photoService';
import { toClientError } from '../file-ops/infra/http-error-mapper';

const router: IRouter = Router();

// ==================== 写真库管理 ====================

/**
 * GET /api/photos/libraries
 * 获取所有写真库列表
 */
router.get('/libraries', async (req, res) => {
  try {
    const libraries = await photoService.getAllLibraries();
    res.json({
      success: true,
      data: libraries
    });
  } catch (error) {
    console.error('[Photos API] 获取写真库列表失败:', error);
    res.status(500).json({
      success: false,
      error: '获取写真库列表失败'
    });
  }
});

/**
 * GET /api/photos/libraries/:id
 * 获取单个写真库详情
 */
router.get('/libraries/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    const library = await photoService.getLibraryById(id);
    if (!library) {
      return res.status(404).json({
        success: false,
        error: '写真库不存在'
      });
    }

    res.json({
      success: true,
      data: library
    });
  } catch (error) {
    console.error('[Photos API] 获取写真库详情失败:', error);
    res.status(500).json({
      success: false,
      error: '获取写真库详情失败'
    });
  }
});

/**
 * POST /api/photos/libraries
 * 创建写真库
 */
router.post('/libraries', async (req, res) => {
  try {
    const { name, path } = req.body;

    if (!name || typeof name !== 'string') {
      return res.status(400).json({
        success: false,
        error: '名称不能为空'
      });
    }

    if (!path || typeof path !== 'string') {
      return res.status(400).json({
        success: false,
        error: '路径不能为空'
      });
    }

    const result = await photoService.createLibrary({ name, path });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json({
      success: true,
      id: result.id,
      message: '写真库创建成功'
    });
  } catch (error) {
    console.error('[Photos API] 创建写真库失败:', error);
    res.status(500).json({
      success: false,
      error: '创建写真库失败'
    });
  }
});

/**
 * PUT /api/photos/libraries/:id
 * 更新写真库
 */
router.put('/libraries/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    const { name, path, isEnabled } = req.body;
    const updates: { name?: string; path?: string; isEnabled?: boolean } = {};

    if (name !== undefined) updates.name = name;
    if (path !== undefined) updates.path = path;
    if (isEnabled !== undefined) updates.isEnabled = isEnabled;

    const result = await photoService.updateLibrary(id, updates);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json({
      success: true,
      message: '写真库更新成功'
    });
  } catch (error) {
    console.error('[Photos API] 更新写真库失败:', error);
    res.status(500).json({
      success: false,
      error: '更新写真库失败'
    });
  }
});

/**
 * DELETE /api/photos/libraries/:id
 * 删除写真库
 */
router.delete('/libraries/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    const result = await photoService.deleteLibrary(id);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json({
      success: true,
      message: '写真库删除成功'
    });
  } catch (error) {
    console.error('[Photos API] 删除写真库失败:', error);
    res.status(500).json({
      success: false,
      error: '删除写真库失败'
    });
  }
});

// ==================== 扫描管理 ====================

/**
 * POST /api/photos/libraries/:id/scan
 * 触发扫描写真库
 */
router.post('/libraries/:id/scan', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    // 异步执行扫描，立即返回
    res.json({
      success: true,
      message: '扫描任务已启动'
    });

    // 在后台执行扫描
    photoService.scanLibrary(id).then(result => {
      console.log(`[Photos API] 扫描完成: 库 ${id}, 新增 ${result.added} 个文件`);
    }).catch(error => {
      console.error(`[Photos API] 扫描失败: 库 ${id}`, error);
    });
  } catch (error) {
    console.error('[Photos API] 启动扫描失败:', error);
    res.status(500).json({
      success: false,
      error: '启动扫描失败'
    });
  }
});

/**
 * POST /api/photos/libraries/:id/rescan
 * 重新扫描写真库（全量）
 */
router.post('/libraries/:id/rescan', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    // 异步执行扫描，立即返回
    res.json({
      success: true,
      message: '重新扫描任务已启动'
    });

    // 在后台执行扫描
    photoService.rescanLibrary(id).then(result => {
      console.log(`[Photos API] 重新扫描完成: 库 ${id}, 新增 ${result.added} 个文件`);
    }).catch(error => {
      console.error(`[Photos API] 重新扫描失败: 库 ${id}`, error);
    });
  } catch (error) {
    console.error('[Photos API] 启动重新扫描失败:', error);
    res.status(500).json({
      success: false,
      error: '启动重新扫描失败'
    });
  }
});

/**
 * GET /api/photos/libraries/:id/scan-progress
 * 获取扫描进度
 */
router.get('/libraries/:id/scan-progress', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    const progress = photoService.getScanProgress(id);

    res.json({
      success: true,
      data: progress || {
        isScanning: false,
        currentFile: 0,
        totalFiles: 0,
        currentPath: '',
        libraryId: id
      }
    });
  } catch (error) {
    console.error('[Photos API] 获取扫描进度失败:', error);
    res.status(500).json({
      success: false,
      error: '获取扫描进度失败'
    });
  }
});

/**
 * POST /api/photos/libraries/:id/abort-scan
 * 中止扫描
 */
router.post('/libraries/:id/abort-scan', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    photoService.abortScan(id);

    res.json({
      success: true,
      message: '扫描已中止'
    });
  } catch (error) {
    console.error('[Photos API] 中止扫描失败:', error);
    res.status(500).json({
      success: false,
      error: '中止扫描失败'
    });
  }
});

// ==================== 条目查询 ====================

/**
 * GET /api/photos/items
 * 分页查询写真条目
 */
router.get('/items', async (req, res) => {
  try {
    const {
      libraryId,
      type,
      keyword,
      tagIds,
      folderName,
      page,
      pageSize
    } = req.query;

    const options: {
      libraryId?: number;
      type?: 'image' | 'video';
      keyword?: string;
      tagIds?: number[];
      folderName?: string;
      page?: number;
      pageSize?: number;
    } = {};

    if (libraryId) {
      const parsed = parseInt(libraryId as string, 10);
      if (!isNaN(parsed)) options.libraryId = parsed;
    }

    if (type && (type === 'image' || type === 'video')) {
      options.type = type;
    }

    if (keyword) {
      options.keyword = String(keyword);
    }

    if (tagIds) {
      try {
        const parsed = JSON.parse(String(tagIds));
        if (Array.isArray(parsed)) {
          options.tagIds = parsed.map(id => parseInt(id, 10)).filter(id => !isNaN(id));
        }
      } catch {
        // 忽略解析错误
      }
    }

    if (folderName) {
      options.folderName = String(folderName);
    }

    if (page) {
      const parsed = parseInt(page as string, 10);
      if (!isNaN(parsed)) options.page = parsed;
    }

    if (pageSize) {
      const parsed = parseInt(pageSize as string, 10);
      if (!isNaN(parsed)) options.pageSize = parsed;
    }

    const result = await photoService.queryItems(options);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('[Photos API] 查询条目失败:', error);
    res.status(500).json({
      success: false,
      error: '查询条目失败'
    });
  }
});

/**
 * GET /api/photos/items/:id
 * 获取条目详情
 */
router.get('/items/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    const item = await photoService.getItemById(id);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: '条目不存在'
      });
    }

    res.json({
      success: true,
      data: item
    });
  } catch (error) {
    console.error('[Photos API] 获取条目详情失败:', error);
    res.status(500).json({
      success: false,
      error: '获取条目详情失败'
    });
  }
});

// ==================== 标签管理 ====================

/**
 * GET /api/photos/tags
 * 获取所有标签
 */
router.get('/tags', async (req, res) => {
  try {
    const { type } = req.query;

    let tags;
    if (type && (type === 'author' || type === 'collection' || type === 'general')) {
      tags = await photoService.getTagsByType(type);
    } else {
      tags = await photoService.getAllTags();
    }

    res.json({
      success: true,
      data: tags
    });
  } catch (error) {
    console.error('[Photos API] 获取标签失败:', error);
    res.status(500).json({
      success: false,
      error: '获取标签失败'
    });
  }
});

/**
 * POST /api/photos/tags
 * 创建标签
 */
router.post('/tags', async (req, res) => {
  try {
    const { name, type } = req.body;

    if (!name || typeof name !== 'string') {
      return res.status(400).json({
        success: false,
        error: '标签名称不能为空'
      });
    }

    const tagType = type && ['author', 'collection', 'general'].includes(type)
      ? type
      : 'general';

    const result = await photoService.createTag(name, tagType);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error
      });
    }

    res.json({
      success: true,
      id: result.id,
      message: '标签创建成功'
    });
  } catch (error) {
    console.error('[Photos API] 创建标签失败:', error);
    res.status(500).json({
      success: false,
      error: '创建标签失败'
    });
  }
});

/**
 * GET /api/photos/libraries/:id/folders
 * 获取写真库的所有文件夹
 */
router.get('/libraries/:id/folders', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({
        success: false,
        error: '无效的ID'
      });
    }

    const folders = await photoService.getLibraryFolders(id);

    res.json({
      success: true,
      data: folders
    });
  } catch (error) {
    console.error('[Photos API] 获取文件夹列表失败:', error);
    res.status(500).json({
      success: false,
      error: '获取文件夹列表失败'
    });
  }
});

/**
 * GET /api/photos/stats
 * 获取全局统计
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = await photoService.getGlobalStats();

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('[Photos API] 获取统计信息失败:', error);
    res.status(500).json({
      success: false,
      error: '获取统计信息失败'
    });
  }
});

export { router as photoRouter };
