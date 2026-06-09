import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { fileSequelizeRepo, excludeRuleSequelizeRepo, fileContentSequelizeRepo } from '../repository/sequelize';
import { ContentIndexer } from './contentIndexer';
import { ThumbnailService } from './thumbnailService';
import { publishIndexingProgress } from '../utils/indexingProgressBus';

export interface FileInfo {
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
}

interface IndexProgress {
  progress: number;
  currentPath: string;
  currentFile: number;
  totalFiles: number;
}

export class FileIndexer {
  private contentIndexer: ContentIndexer;
  private thumbnailService: ThumbnailService;
  private isIndexing = false;
  private indexedCount = 0;
  private totalFiles = 0;
  private currentPath = '';
  private onProgress?: (progress: IndexProgress) => void;
  private indexedPaths: Set<string> = new Set();
  private indexedFileIds: Map<string, number> = new Map();
  private indexedFileModifiedTimes: Map<string, string> = new Map();
  private readonly concurrency: number;
  private excludeRules: Array<{ rule_type: string; pattern: string; is_regex: boolean }> = [];

  constructor() {
    this.contentIndexer = new ContentIndexer();
    this.thumbnailService = ThumbnailService.getInstance();
    const cpuCount = Math.max(1, os.cpus().length);
    this.concurrency = Math.max(1, Math.floor(cpuCount * 0.7));
  }

  async startIndexing(
    paths: string[],
    options: {
      excludeC?: boolean;
      excludeNodeModules?: boolean;
      incremental?: boolean;
      onProgress?: (progress: IndexProgress) => void;
    } = {}
  ): Promise<void> {
    console.log('[FileIndexer] startIndexing 被调用了! paths:', paths);
    console.log('[FileIndexer] options:', options);

    if (this.isIndexing) {
      console.log('[FileIndexer] 已有索引在执行中，抛出错误');
      throw new Error('Indexing already in progress');
    }

    console.log('[FileIndexer] 开始初始化状态');
    this.isIndexing = true;
    this.indexedCount = 0;
    this.totalFiles = 0;
    this.currentPath = '';
    this.onProgress = options.onProgress;
    this.indexedPaths.clear();
    this.indexedFileIds.clear();
    this.indexedFileModifiedTimes.clear();

    console.log('[FileIndexer] 发布 start 事件到 WebSocket');
    publishIndexingProgress({
      isIndexing: true,
      progress: 0,
      currentPath: '',
      currentFile: 0,
      totalFiles: 0,
      event: 'start',
      timestamp: Date.now()
    });

    try {
      console.log('[FileIndexer] 加载排除规则');
      await this.loadExcludeRules();
      console.log('[FileIndexer] 排除规则加载完成');

      if (options.incremental !== false) {
        console.log('[FileIndexer] 开始加载已索引路径');
        await this.loadIndexedPaths();
        console.log('[FileIndexer] 已索引路径加载完成');
      }

      console.log('[FileIndexer] 开始扫描目录');
      const queue: string[] = [];
      for (const input of paths) {
        console.log('[FileIndexer] 处理路径:', input);
        const normalized = input.length === 2 && input.endsWith(':') ? `${input}\\` : input;
        console.log('[FileIndexer] 规范化后:', normalized);
        queue.push(path.normalize(normalized));
      }
      console.log('[FileIndexer] 初始队列:', queue);

      while (queue.length > 0 && this.isIndexing) {
        const currentDir = queue.shift()!;
        const entries = await this.safeReadDir(currentDir);
        for (const entry of entries) {
          if (!this.isIndexing) break;
          const fullPath = path.join(currentDir, entry.name);
          this.currentPath = fullPath;

          if (this.shouldExcludePath(fullPath)) {
            continue;
          }

          if (entry.isDirectory()) {
            queue.push(fullPath);
            continue;
          }

          if (!entry.isFile()) {
            continue;
          }

          this.totalFiles += 1;
          await this.indexFile(fullPath);
          this.indexedCount += 1;

          if (this.onProgress && this.indexedCount % 100 === 0) {
            const payload = this.getProgress();
            this.onProgress(payload);
            publishIndexingProgress({
              ...payload,
              event: 'progress',
              timestamp: Date.now()
            });
          }
        }
      }

      publishIndexingProgress({
        isIndexing: false,
        progress: 1,
        currentPath: this.currentPath,
        currentFile: this.indexedCount,
        totalFiles: this.totalFiles,
        event: 'complete',
        timestamp: Date.now()
      });
    } catch (error) {
      publishIndexingProgress({
        isIndexing: false,
        progress: this.totalFiles > 0 ? this.indexedCount / this.totalFiles : 0,
        currentPath: this.currentPath,
        currentFile: this.indexedCount,
        totalFiles: this.totalFiles,
        event: 'error',
        timestamp: Date.now(),
        message: error instanceof Error ? error.message : String(error)
      });
      throw error;
    } finally {
      this.isIndexing = false;
    }
  }

  stopIndexing(): void {
    this.isIndexing = false;
    publishIndexingProgress({
      isIndexing: false,
      progress: this.totalFiles > 0 ? this.indexedCount / this.totalFiles : 0,
      currentPath: this.currentPath,
      currentFile: this.indexedCount,
      totalFiles: this.totalFiles,
      event: 'stop',
      timestamp: Date.now()
    });
  }

  getProgress() {
    return {
      isIndexing: this.isIndexing,
      progress: this.totalFiles > 0 ? this.indexedCount / this.totalFiles : 0,
      currentPath: this.currentPath,
      currentFile: this.indexedCount,
      totalFiles: this.totalFiles
    };
  }

  async loadExcludeRules(): Promise<void> {
    try {
      const rules = await excludeRuleSequelizeRepo.findEnabled();
      this.excludeRules = rules.map(r => ({
        rule_type: r.rule_type,
        pattern: r.pattern,
        is_regex: Boolean(r.is_regex)
      }));
    } catch {
      this.excludeRules = [
        { rule_type: 'directory', pattern: 'node_modules', is_regex: false },
        { rule_type: 'directory', pattern: '.git', is_regex: false },
        { rule_type: 'directory', pattern: '.svn', is_regex: false }
      ];
    }
  }

  private async loadIndexedPaths(): Promise<void> {
    const rows = await fileSequelizeRepo.getAllFilePaths();
    for (const row of rows) {
      const joined = path.normalize(path.join(row.path, row.name));
      this.indexedPaths.add(joined);
      this.indexedFileIds.set(joined, Number(row.id));
      this.indexedFileModifiedTimes.set(joined, String(row.name));
    }
  }

  private shouldExcludePath(filePath: string): boolean {
    const normalized = filePath.toLowerCase();
    const parts = normalized.split(/[\\/]/).filter(Boolean);

    for (const rule of this.excludeRules) {
      if (rule.is_regex) {
        try {
          const regex = new RegExp(rule.pattern, 'i');
          if (regex.test(filePath)) return true;
        } catch {
          // ignore invalid regex
        }
        continue;
      }

      const pattern = String(rule.pattern || '').toLowerCase();
      if (!pattern) continue;

      if (rule.rule_type === 'directory') {
        if (parts.some((p) => p === pattern)) return true;
      } else if (normalized.includes(pattern)) {
        return true;
      }
    }

    return false;
  }

  private async safeReadDir(dirPath: string) {
    try {
      return await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return [];
    }
  }

  private async indexFile(filePath: string): Promise<void> {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) return;

    // 提取扩展名，最多32字符（匹配数据库字段长度限制）
    let extension = path.extname(filePath).toLowerCase().replace('.', '');
    if (extension.length > 32) {
      console.warn(`[FileIndexer] 扩展名过长，已截断: ${filePath} (${extension.length} -> 32)`)
      extension = extension.substring(0, 32)
    }
    const name = path.basename(filePath);
    let dirPath = path.dirname(filePath);
    if (dirPath.length === 2 && dirPath.endsWith(':')) {
      dirPath = `${dirPath}\\`;
    }

    const formatDateTime = (date: Date): string => {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
    };

    let hash = '';
    try {
      if (stats.size <= 100 * 1024 * 1024) {
        const fileBuffer = await fs.readFile(filePath);
        hash = crypto.createHash('md5').update(fileBuffer).digest('hex');
      }
    } catch {
      hash = '';
    }

    const isHidden = name.startsWith('.');
    const isReadonly = (stats.mode & 0o200) === 0;
    const isSystem = false;
    const attributes = [
      isHidden ? 'hidden' : '',
      isReadonly ? 'readonly' : '',
      isSystem ? 'system' : ''
    ].filter(Boolean).join(',');

    const fileInfo: FileInfo = {
      name,
      path: dirPath,
      extension,
      size: stats.size,
      created_time: formatDateTime(stats.birthtime),
      modified_time: formatDateTime(stats.mtime),
      accessed_time: formatDateTime(stats.atime),
      hash,
      is_hidden: isHidden,
      is_readonly: isReadonly,
      is_system: isSystem,
      attributes
    };

    const normalizedPath = path.normalize(filePath);
    const existingId = this.indexedFileIds.get(normalizedPath);
    let fileId: number;

    if (existingId) {
      await fileSequelizeRepo.updateFile(BigInt(existingId), {
        name: fileInfo.name,
        path: fileInfo.path,
        extension: fileInfo.extension,
        size: fileInfo.size,
        modifiedTime: new Date(fileInfo.modified_time),
        accessedTime: new Date(fileInfo.accessed_time),
        hash: fileInfo.hash,
        isHidden: fileInfo.is_hidden,
        isReadonly: fileInfo.is_readonly,
        isSystem: fileInfo.is_system,
        attributes: fileInfo.attributes,
      });
      fileId = existingId;
    } else {
      const newFile = await fileSequelizeRepo.addFile({
        name: fileInfo.name,
        path: fileInfo.path,
        extension: fileInfo.extension,
        size: fileInfo.size,
        createdTime: new Date(fileInfo.created_time),
        modifiedTime: new Date(fileInfo.modified_time),
        accessedTime: new Date(fileInfo.accessed_time),
        hash: fileInfo.hash,
        isHidden: fileInfo.is_hidden,
        isReadonly: fileInfo.is_readonly,
        isSystem: fileInfo.is_system,
        attributes: fileInfo.attributes,
      });
      fileId = Number(newFile.id);
      this.indexedFileIds.set(normalizedPath, fileId);
    }

    this.indexedPaths.add(normalizedPath);
    this.indexedFileModifiedTimes.set(normalizedPath, fileInfo.modified_time);

    if (fileId > 0 && this.contentIndexer.isTextFile(filePath)) {
      const hasContent = await fileContentSequelizeRepo.hasContentIndex(BigInt(fileId));
      if (!hasContent) {
        await this.contentIndexer.indexFileContent(fileId, filePath);
      }
    }

    // 生成媒体文件缩略图
    if (fileId > 0 && this.thumbnailService.isMediaFile(extension)) {
      const hasThumbnail = await this.checkHasThumbnail(fileId);
      if (!hasThumbnail) {
        await this.generateThumbnailForFile(fileId, filePath, extension, stats.size);
      }
    }
  }

  /**
   * 检查文件是否已有缩略图
   */
  private async checkHasThumbnail(fileId: number): Promise<boolean> {
    try {
      const thumbnail = await this.thumbnailService.getThumbnail(fileId);
      return thumbnail !== null;
    } catch {
      return false;
    }
  }

  /**
   * 为媒体文件生成缩略图
   */
  private async generateThumbnailForFile(
    fileId: number,
    filePath: string,
    extension: string,
    fileSize: number
  ): Promise<void> {
    try {
      const result = await this.thumbnailService.generateThumbnail(
        filePath,
        fileId,
        extension,
        fileSize
      );

      if (result.success) {
        const thumbnailType = this.thumbnailService.isVideoFile(extension)
          ? 'video' as const
          : 'image' as const;
        await this.thumbnailService.saveThumbnailRecord(
          fileId,
          result,
          thumbnailType === 'video' ? 'video' as any : 'image' as any,
          fileSize
        );
      }
    } catch (error) {
      // 缩略图生成失败不影响索引过程
      console.error(`[FileIndexer] 生成缩略图失败: ${filePath}`, error);
    }
  }
}
