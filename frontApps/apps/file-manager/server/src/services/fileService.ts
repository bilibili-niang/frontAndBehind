import path from 'path';
import { fork, type ChildProcess } from 'child_process';
import { DatabaseService } from './databaseService';
import { FileIndexer } from './fileIndexer';
import { ContentIndexer } from './contentIndexer';
import { publishIndexingProgress } from '../utils/indexingProgressBus';
import type { IFileOps } from '../file-ops/domain/file-ops.interface';
import { NodeFileOps } from '../file-ops/infra/node-file-ops';
import { FileOpsError } from '../file-ops/domain/file-ops.errors';
import { isPathInside, normalizeAndResolvePath } from '../file-ops/infra/path-policy';

export interface FileResult {
  id: number;
  name: string;
  path: string;
  extension: string;
  size: number;
  created_time: string;
  modified_time: string;
  accessed_time: string;
  hash: string;
  is_hidden: boolean;
  is_readonly: boolean;
  is_system: boolean;
  attributes: string;
  thumbnail?: {
    url: string;
    width: number;
    height: number;
  } | null;
}

export interface SearchResult {
  files: FileResult[];
  totalPages: number;
  currentPage: number;
}

export interface FileCounts {
  all: number;
  image: number;
  document: number;
  code: number;
  video: number;
  audio: number;
  archive: number;
  executable: number;
  other: number;
}

/**
 * 单例模式：确保自动索引和 API 路由共享同一个 FileIndexer 实例
 * 否则进度查询会指向一个没有在扫描的空实例
 */
let fileServiceInstance: FileService | null = null;

export class FileService {
  private dbService: DatabaseService;
  private fileIndexer: FileIndexer;
  private contentIndexer: ContentIndexer;
  private fileOps: IFileOps;
  private indexingWorker: ChildProcess | null = null;
  private indexingState = {
    isIndexing: false,
    progress: 0,
    currentPath: '',
    currentFile: 0,
    totalFiles: 0,
    event: 'idle',
    timestamp: Date.now()
  } as any;

  constructor() {
    this.dbService = new DatabaseService();
    this.fileIndexer = new FileIndexer();
    this.contentIndexer = new ContentIndexer();
    this.fileOps = new NodeFileOps();
  }

  static getInstance(): FileService {
    if (!fileServiceInstance) {
      fileServiceInstance = new FileService();
    }
    return fileServiceInstance;
  }

  // 搜索文件
  async searchFiles(
    query: string,
    page: number,
    pageSize: number,
    options: {
      fileType?: string;
      extensions?: string[];
      minSize?: number;
      maxSize?: number;
      directoryPaths?: string[];
      directoryKeyword?: string;
      excludeDirectoryPaths?: string[];
    } = {}
  ): Promise<SearchResult> {
    return this.dbService.searchFiles(query, page, pageSize, options);
  }

  // 按分类获取文件
  async getFilesByCategory(
    category: string,
    page: number,
    pageSize: number,
    directoryPaths?: string[],
    directoryKeyword?: string,
    excludeDirectoryPaths?: string[]
  ): Promise<SearchResult> {
    return this.dbService.getFilesByCategory(
      category,
      page,
      pageSize,
      directoryPaths,
      directoryKeyword,
      excludeDirectoryPaths
    );
  }

  async getDirectorySuggestions(keyword: string, limit: number): Promise<string[]> {
    return this.dbService.getDirectorySuggestions(keyword, limit);
  }

  async listDirectories(parent: string): Promise<Array<{ name: string; fullPath: string }>> {
    return this.fileOps.listDirectories(parent);
  }

  async findFirstExistingPath(candidates: string[]): Promise<string | null> {
    return this.fileOps.findFirstExistingPath(candidates);
  }

  async statFile(filePath: string): Promise<{ size: number }> {
    return this.fileOps.stat(filePath);
  }

  // 搜索文件内容
  async searchFileContent(
    keyword: string,
    page: number,
    pageSize: number
  ): Promise<{
    results: Array<{
      id: number;
      name: string;
      path: string;
      extension: string;
      size: number;
      modified_time: string;
      contentPreview: string;
      matchCount: number;
    }>;
    totalPages: number;
    currentPage: number;
  }> {
    return this.contentIndexer.searchContent(keyword, page, pageSize);
  }

  // 获取内容索引统计
  async getContentIndexStats(): Promise<{
    totalFiles: number;
    indexedFiles: number;
    lastIndexed: string | null;
  }> {
    return this.dbService.getContentIndexStats();
  }

  // 获取文件统计
  async getFileCounts(): Promise<FileCounts> {
    return this.dbService.getFileCounts();
  }

  // 刷新文件统计（索引完成后同步状态）
  private async refreshFileCounts(): Promise<void> {
    const counts = await this.dbService.getFileCounts();
    this.indexingState = {
      ...this.indexingState,
      totalFiles: Number(counts?.all || 0),
      timestamp: Date.now()
    };
    publishIndexingProgress(this.indexingState);
  }

  // 开始索引 - 立即返回，在后台运行
  async startIndexing(paths: string[]): Promise<void> {
    if (this.indexingWorker) {
      throw new Error('Indexing already in progress');
    }

    const isTsRuntime = __filename.endsWith('.ts');
    const workerPath = isTsRuntime
      ? path.join(__dirname, '../workers/indexingWorker.ts')
      : path.join(__dirname, '../workers/indexingWorker.js');

    const worker = fork(workerPath, [], {
      execPath: process.execPath,
      execArgv: isTsRuntime ? ['--require', 'tsx/cjs'] : []
    });

    this.indexingWorker = worker;
    this.indexingState = {
      isIndexing: true,
      progress: 0,
      currentPath: '',
      currentFile: 0,
      totalFiles: 0,
      event: 'start',
      timestamp: Date.now()
    };
    publishIndexingProgress(this.indexingState);

    worker.on('message', async (payload: any) => {
      if (!payload || typeof payload !== 'object') return;

      const nextState = {
        isIndexing: Boolean(payload.isIndexing),
        progress: Number(payload.progress) || 0,
        currentPath: String(payload.currentPath || ''),
        currentFile: Number(payload.currentFile) || 0,
        totalFiles: Number(payload.totalFiles) || 0,
        event: payload.type || payload.event || 'progress',
        timestamp: Date.now(),
        message: payload.message
      };
      this.indexingState = nextState;
      publishIndexingProgress(nextState);

      if (payload.type === 'complete') {
        // 子进程已将数据保存到磁盘，主进程需要重新加载内存数据库才能看到新数据
        this.fileIndexer.reloadDatabase();
        await this.refreshFileCounts();
      }
    });

    worker.on('exit', () => {
      this.indexingWorker = null;
      if (this.indexingState.isIndexing) {
        this.indexingState = {
          ...this.indexingState,
          isIndexing: false,
          event: 'stop',
          timestamp: Date.now()
        };
        publishIndexingProgress(this.indexingState);
      }
    });

    worker.send({ type: 'start', paths });
  }

  // 停止索引
  async stopIndexing(): Promise<void> {
    if (this.indexingWorker) {
      this.indexingWorker.send({ type: 'stop' });
      this.indexingState = {
        ...this.indexingState,
        isIndexing: false,
        event: 'stop',
        timestamp: Date.now()
      };
      publishIndexingProgress(this.indexingState);
      return;
    }
    this.fileIndexer.stopIndexing();
  }

  // 获取索引进度
  async getIndexingProgress() {
    if (this.indexingWorker) {
      return {
        isIndexing: this.indexingState.isIndexing,
        progress: this.indexingState.progress,
        currentPath: this.indexingState.currentPath,
        currentFile: this.indexingState.currentFile,
        totalFiles: this.indexingState.totalFiles
      };
    }
    return this.fileIndexer.getProgress();
  }

  // 重新加载排除规则（用于规则变更后立即影响后续扫描）
  async reloadExcludeRules(): Promise<void> {
    await this.fileIndexer.loadExcludeRules();
  }

  // 清除所有数据
  async clearAllData(): Promise<void> {
    console.log('[文件服务] 清空所有数据');
    await this.dbService.clearAllData();
  }

  // 获取文件打开方式配置列表
  async getFileOpenConfigs(): Promise<Array<{
    extension: string;
    open_method: string;
    internal_viewer: string | null;
  }>> {
    return this.dbService.getFileOpenConfigs();
  }

  // 获取单个文件类型的打开方式配置
  async getFileOpenConfig(extension: string): Promise<{
    open_method: string;
    internal_viewer: string | null;
  } | null> {
    return this.dbService.getFileOpenConfig(extension);
  }

  // 保存文件打开方式配置
  async saveFileOpenConfig(
    extension: string,
    openMethod: string,
    internalViewer: string | null
  ): Promise<void> {
    await this.dbService.saveFileOpenConfig(extension, openMethod, internalViewer || undefined);
  }

  // 删除文件打开方式配置
  async deleteFileOpenConfig(extension: string): Promise<void> {
    await this.dbService.deleteFileOpenConfig(extension);
  }

  async deleteFileById(id: number): Promise<boolean> {
    return this.dbService.deleteFile(id);
  }

  async moveFileToRecycleBinById(id: number, recycleBinPath: string): Promise<void> {
    const file = await this.dbService.getFileById(id);
    if (!file) {
      throw new FileOpsError('FILE_NOT_FOUND', '文件索引不存在');
    }

    const sourcePath = path.join(file.path, file.name);
    try {
      await this.fileOps.access(sourcePath);
    } catch {
      throw new FileOpsError('FILE_NOT_FOUND', '源文件不存在，可能已被移动或删除');
    }

    const recycleRoot = String(recycleBinPath || '').trim();
    if (!recycleRoot) {
      throw new FileOpsError('RECYCLE_NOT_CONFIGURED', '未配置垃圾桶目录，请先在设置中指定');
    }

    const normalizedSource = normalizeAndResolvePath(sourcePath);
    const normalizedRecycleRoot = normalizeAndResolvePath(recycleRoot);
    if (isPathInside(normalizedRecycleRoot, normalizedSource)) {
      await this.dbService.deleteFile(id);
      return;
    }

    await this.fileOps.ensureDir(normalizedRecycleRoot);

    await this.fileOps.moveWithConflictFallback(sourcePath, normalizedRecycleRoot, file.name);

    await this.dbService.deleteFile(id);
  }

  async moveFileByIdToDirectory(id: number, targetDirectory: string): Promise<void> {
    const file = await this.dbService.getFileById(id);
    if (!file) {
      throw new FileOpsError('FILE_NOT_FOUND', '文件索引不存在');
    }

    const sourcePath = path.join(file.path, file.name);
    const targetRoot = String(targetDirectory || '').trim();
    if (!targetRoot) {
      throw new FileOpsError('INVALID_PATH', '目标目录不能为空');
    }

    const normalizedSource = normalizeAndResolvePath(sourcePath);
    const normalizedTargetRoot = normalizeAndResolvePath(targetRoot);
    if (isPathInside(normalizedTargetRoot, normalizedSource)) {
      throw new FileOpsError('INVALID_PATH', '目标目录不能是源文件所在目录的父路径');
    }

    await this.fileOps.ensureDir(normalizedTargetRoot);

    // 执行移动并获取目标路径信息
    const { targetPath, finalFilename } = await this.fileOps.moveWithConflictFallback(sourcePath, normalizedTargetRoot, file.name);

    // 获取新文件的 stat 信息
    let statInfo: { size: number; mtime: Date; atime: Date; birthtime: Date };
    try {
      statInfo = await this.fileOps.stat(targetPath);
    } catch {
      // stat 失败时使用原值
      const now = new Date();
      statInfo = { size: file.size, mtime: now, atime: now, birthtime: now };
    }

    // 将日期转换为 MySQL DATETIME 格式 (YYYY-MM-DD HH:MM:SS)
    const formatDateTime = (date: Date): string => {
      return date.getFullYear() + '-' +
        String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0') + ' ' +
        String(date.getHours()).padStart(2, '0') + ':' +
        String(date.getMinutes()).padStart(2, '0') + ':' +
        String(date.getSeconds()).padStart(2, '0');
    };

    // 更新索引记录而不是删除
    await this.dbService.updateFile(id, {
      name: finalFilename,
      path: normalizedTargetRoot,
      extension: path.extname(finalFilename).toLowerCase(),
      size: statInfo.size,
      created_time: file.created_time,
      modified_time: formatDateTime(statInfo.mtime),
      accessed_time: formatDateTime(statInfo.atime),
      hash: file.hash,
      is_hidden: file.is_hidden,
      is_readonly: file.is_readonly,
      is_system: file.is_system,
      attributes: file.attributes
    });
  }

  // 打开文件
  async openFile(filePath: string): Promise<string> {
    try {
      // 先检查文件是否存在
      await this.fileOps.access(filePath);
      const content = await this.fileOps.readText(filePath);
      return content;
    } catch (error: any) {
      console.error('[文件服务] 打开文件失败:', error);
      if (error.code === 'ENOENT') {
        throw new Error('文件不存在，可能已被删除或移动');
      }
      throw new Error('Failed to open file');
    }
  }

  // 保存文件
  async saveFile(filePath: string, content: string): Promise<void> {
    try {
      await this.fileOps.writeText(filePath, content);
    } catch (error) {
      console.error('[文件服务] 保存文件失败:', error);
      throw new Error('Failed to save file');
    }
  }

  // 获取图片文件 Buffer
  async getImageBuffer(filePath: string): Promise<Buffer> {
    try {
      const buffer = await this.fileOps.readBuffer(filePath);
      return buffer;
    } catch (error) {
      console.error('[文件服务] 读取图片失败:', error);
      throw new Error('Failed to read image file');
    }
  }

  // 用系统默认程序打开文件
  async openWithSystem(filePath: string): Promise<void> {
    try {
      const { exec } = await import('child_process');
      const platform = process.platform;
      
      let command: string;
      if (platform === 'win32') {
        command = `start "" "${filePath}"`;
      } else if (platform === 'darwin') {
        command = `open "${filePath}"`;
      } else {
        command = `xdg-open "${filePath}"`;
      }
      
      exec(command, (error) => {
        if (error) {
          console.error('[文件服务] 系统打开文件失败:', error);
        }
      });
    } catch (error) {
      console.error('[文件服务] 系统打开文件失败:', error);
      throw new Error('Failed to open file with system');
    }
  }

  // 解析 docx 文件内容为 HTML
  async parseDocx(filePath: string): Promise<{ html: string; text: string }> {
    try {
      const mammoth = await import('mammoth');
      const result = await mammoth.default.convertToHtml({ path: filePath });
      const textResult = await mammoth.default.extractRawText({ path: filePath });
      
      return {
        html: result.value,
        text: textResult.value
      };
    } catch (error) {
      console.error('[文件服务] 解析 DOCX 失败:', error);
      throw new Error('Failed to parse docx file');
    }
  }
}
