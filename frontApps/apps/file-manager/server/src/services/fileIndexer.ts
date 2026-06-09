import fs from 'fs/promises';
import path from 'path';
import { DatabaseService } from './databaseService';
import { ContentIndexer } from './contentIndexer';
import { getWalker } from './walker';
import os from 'os';
import crypto from 'crypto';
import { appendFile, mkdirSync, existsSync } from 'fs';
import { publishIndexingProgress } from '../utils/indexingProgressBus';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { generateVideoThumbnail } from './videoThumbnailService';

const MAX_CONTENT_INDEX_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_HASH_SIZE_BYTES = 10 * 1024 * 1024;
const execFileAsync = promisify(execFile);
const VIDEO_EXTENSIONS = new Set([
  'mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', 'm2v', 'ts', 'm2ts'
]);

// 日志文件路径 - 使用动态路径
const LOG_DIR = path.join(process.cwd(), '.logs', 'indexer');
const LOG_FILE = path.join(LOG_DIR, 'fileIndexer.log');

// 确保日志目录存在
if (!existsSync(LOG_DIR)) {
  mkdirSync(LOG_DIR, { recursive: true });
}

// 写入日志的辅助函数
function writeLog(message: string) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  appendFile(LOG_FILE, logLine, (e) => {
    if (e) {
      console.error('[日志写入] 失败:', e);
    }
  });
}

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
  private dbService: DatabaseService;
  private contentIndexer: ContentIndexer;
  private isIndexing: boolean = false;
  private indexedCount: number = 0;
  private totalFiles: number = 0;
  private currentPath: string = '';
  private onProgress?: (progress: IndexProgress) => void;
  private readonly concurrency: number;
  private readonly minConcurrency: number;
  private ioPressureCooldownUntil = 0;
  private readonly maxHashConcurrency = 1;
  private readonly maxContentConcurrency = 1;
  private activeHashTasks = 0;
  private activeContentTasks = 0;
  private lastDiskBusyPercent: number | null = null;
  private lastDiskBusyCheckAt = 0;
  private readonly diskBusyCheckIntervalMs = 5000;
  private readonly diskBusyThresholdPercent = 75;
  private indexedPaths: Set<string> = new Set();
  private indexedFileIds: Map<string, number> = new Map();  // 路径 -> fileId
  private indexedFileModifiedTimes: Map<string, string> = new Map();  // 路径 -> modified_time
  private fileQueue: string[] = [];

  constructor() {
    this.dbService = new DatabaseService();
    this.contentIndexer = new ContentIndexer();
    // 使用 CPU 线程数的 70% 作为并发度（至少 1）
    const cpuCount = Math.max(1, os.cpus().length);
    this.concurrency = Math.max(1, Math.floor(cpuCount * 0.7));
    this.minConcurrency = Math.max(1, Math.floor(this.concurrency * 0.3));
    console.log(`[扫描] 并发度设置: ${this.concurrency} (CPU: ${cpuCount}, 比例: 70%)`);
  }

  private async getDiskBusyPercent(): Promise<number | null> {
    const now = Date.now();
    if (now - this.lastDiskBusyCheckAt < this.diskBusyCheckIntervalMs) {
      return this.lastDiskBusyPercent;
    }
    this.lastDiskBusyCheckAt = now;

    if (process.platform !== 'win32') {
      this.lastDiskBusyPercent = null;
      return null;
    }

    try {
      const { stdout } = await execFileAsync('typeperf', ['\\PhysicalDisk(_Total)\\% Disk Time', '-sc', '1']);
      const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1] || '';
      const match = last.match(/"([\d\.]+)"\s*$/);
      if (!match) {
        this.lastDiskBusyPercent = null;
        return null;
      }
      const value = Number(match[1]);
      this.lastDiskBusyPercent = Number.isFinite(value) ? value : null;
      return this.lastDiskBusyPercent;
    } catch {
      this.lastDiskBusyPercent = null;
      return null;
    }
  }

  private async getAdaptiveConcurrency(): Promise<number> {
    if (Date.now() < this.ioPressureCooldownUntil) {
      return 1;
    }
    const diskBusy = await this.getDiskBusyPercent();
    if (diskBusy === null) return this.concurrency;
    if (diskBusy >= this.diskBusyThresholdPercent) {
      const lowered = this.minConcurrency;
      console.log(`[扫描] 磁盘占用 ${diskBusy.toFixed(1)}% >= ${this.diskBusyThresholdPercent}%，并发降至 ${lowered}`);
      return lowered;
    }
    return this.concurrency;
  }

  private markIoPressure(): void {
    this.ioPressureCooldownUntil = Date.now() + 10000;
  }

  private async waitForSlot(type: 'hash' | 'content'): Promise<void> {
    const isHash = type === 'hash';
    const max = isHash ? this.maxHashConcurrency : this.maxContentConcurrency;
    while (this.isIndexing) {
      const active = isHash ? this.activeHashTasks : this.activeContentTasks;
      if (active < max) {
        if (isHash) {
          this.activeHashTasks += 1;
        } else {
          this.activeContentTasks += 1;
        }
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }

  private releaseSlot(type: 'hash' | 'content'): void {
    if (type === 'hash') {
      this.activeHashTasks = Math.max(0, this.activeHashTasks - 1);
      return;
    }
    this.activeContentTasks = Math.max(0, this.activeContentTasks - 1);
  }

  // 开始索引
  async startIndexing(
    paths: string[],
    options: {
      excludeC?: boolean;
      excludeNodeModules?: boolean;
      incremental?: boolean;
      onProgress?: (progress: IndexProgress) => void;
    } = {}
  ): Promise<void> {
    if (this.isIndexing) {
      throw new Error('Indexing already in progress');
    }

    this.isIndexing = true;
    this.indexedCount = 0;
    this.totalFiles = 0;
    this.currentPath = '';
    this.onProgress = options.onProgress;
    this.indexedPaths.clear();
    this.indexedFileIds.clear();
    this.indexedFileModifiedTimes.clear();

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
      // 加载排除规则
      await this.loadExcludeRules();

      // 如果是增量索引，加载已索引的文件路径
      if (options.incremental !== false) {
        await this.loadIndexedPaths();
      }

      // 直接扫描并索引文件，边扫描边处理
      let totalFilesFound = 0;
      for (const drive of paths) {
        if (!this.isIndexing) break;
        // 修复驱动器路径格式：确保根目录有反斜杠
        let normalizedDrive = drive;
        // D: -> D:\, E: -> E:\
        if (normalizedDrive.length === 2 && normalizedDrive[1] === ':') {
          normalizedDrive = normalizedDrive + '\\';
        }
        writeLog(`[startIndexing] Scanning drive: ${drive} -> ${normalizedDrive}`);
        const driveFileCount = await this.scanAndIndexFiles(normalizedDrive, options);
        totalFilesFound += driveFileCount;
      }
      this.totalFiles = totalFilesFound;
      console.log(`[扫描完成] 发现并索引文件总数: ${this.totalFiles}`);

      console.log(`[扫描完成] 实际索引文件数: ${this.indexedCount}`);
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
      console.error('[扫描出错]:', error);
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

  // 停止索引
  stopIndexing(): void {
    console.log('[扫描] 正在停止...');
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

  // 获取索引进度
  getProgress() {
    const progress = {
      isIndexing: this.isIndexing,
      progress: this.totalFiles > 0 ? this.indexedCount / this.totalFiles : 0,
      currentPath: this.currentPath,
      currentFile: this.indexedCount,
      totalFiles: this.totalFiles
    };
    if (progress.isIndexing) {
      console.log('[索引进度查询]', `正在索引: ${progress.isIndexing}, 当前: ${progress.currentFile}/${progress.totalFiles}, 进度: ${(progress.progress * 100).toFixed(1)}%, 路径: ${progress.currentPath}`);
    }
    return progress;
  }

  // 强制同步保存数据库（用于子进程退出前确保数据落盘）
  flushDatabase(): void {
    console.log('[FileIndexer] Flushing database to disk...');
    this.dbService.flushSync();
  }

  // 从磁盘重新加载数据库（主进程在子进程完成后调用）
  reloadDatabase(): void {
    console.log('[FileIndexer] Reloading database from disk...');
    this.dbService.reloadFromDisk();
  }

  // 加载已索引的文件路径
  private async loadIndexedPaths(): Promise<void> {
    try {
      // 从数据库加载已索引的文件路径和修改时间
      const files = await this.dbService.getAllFilePaths();
      for (const file of files) {
        // 标准化路径格式
        const normalizedPath = path.normalize(path.join(file.path, file.name));
        this.indexedPaths.add(normalizedPath);
        this.indexedFileIds.set(normalizedPath, file.id);
        this.indexedFileModifiedTimes.set(normalizedPath, file.modified_time);
      }
      console.log(`[扫描] 已加载历史索引路径: ${this.indexedPaths.size} 条`);
    } catch (error) {
      console.warn('[扫描] 加载历史索引路径失败:', error);
    }
  }

  // 排除规则缓存
  private excludeRules: Array<{
    rule_type: string;
    pattern: string;
    is_regex: boolean;
  }> = [];

  // 加载排除规则
  async loadExcludeRules(): Promise<void> {
    try {
      this.excludeRules = await this.dbService.getEnabledExcludeRules();
      console.log(`[扫描] 已加载排除规则: ${this.excludeRules.length} 条`);
    } catch (error) {
      console.error('[扫描] 加载排除规则失败:', error);
      // 使用默认规则
      this.excludeRules = [
        { rule_type: 'directory', pattern: 'node_modules', is_regex: false },
        { rule_type: 'directory', pattern: '.git', is_regex: false },
        { rule_type: 'directory', pattern: '.svn', is_regex: false }
      ];
    }
  }

  // 检查是否应该排除该路径
  private shouldExcludePath(filePath: string): boolean {
    const normalizedPath = filePath.toLowerCase();
    const pathParts = normalizedPath.split(/[\\/]/).filter(Boolean);
    
    for (const rule of this.excludeRules) {
      if (!rule.is_regex) {
        // 简单字符串匹配
        if (rule.rule_type === 'directory') {
          // 目录名等值匹配，避免 includes 误伤
          const patternLower = rule.pattern.toLowerCase();
          if (pathParts.some(part => part === patternLower)) {
            return true;
          }
        } else {
          // 对非目录规则保留路径包含匹配
          if (normalizedPath.includes(rule.pattern.toLowerCase())) {
            return true;
          }
        }
      } else {
        // 正则表达式匹配
        try {
          const regex = new RegExp(rule.pattern, 'i');
          if (regex.test(filePath)) {
            return true;
          }
        } catch (e) {
          console.warn(`[扫描] 无效的正则表达式: ${rule.pattern}`);
        }
      }
    }
    
    return false;
  }

  // 检查是否应该排除该目录（向后兼容）
  private shouldExcludeDir(dirName: string): boolean {
    const normalizedName = dirName.toLowerCase();
    return this.excludeRules.some(rule => 
      rule.rule_type === 'directory' && 
      !rule.is_regex && 
      normalizedName === rule.pattern.toLowerCase()
    );
  }

  // 扫描并索引文件（基于 Walker 实现高效遍历）
  private async scanAndIndexFiles(
    dirPath: string,
    options: {
      excludeC?: boolean;
      excludeNodeModules?: boolean;
    }
  ): Promise<number> {
    let fileCount = 0;
    const batchSize = 100;
    const filesToIndex: string[] = [];

    try {
      // 检查目录是否存在且可访问
      const dirStat = await fs.stat(dirPath);
      if (!dirStat.isDirectory()) {
        console.warn(`[扫描] 不是目录: ${dirPath}`);
        return 0;
      }

      // 调试日志
      if (dirPath.includes('superUtils') || dirPath === 'E:\\' || dirPath === 'E:') {
        writeLog(`[scanAndIndexFiles] Scanning directory: ${dirPath}`);
      }

      const walker = getWalker();

      await walker.walkAsync(
        dirPath,
        async (entry) => {
          if (!this.isIndexing) return;
          const fullPath = entry.fullPath;

          // 检查是否应该被排除
          if (this.shouldExcludePath(fullPath)) {
            return;
          }

          const normalizedPath = path.normalize(fullPath);
          const isNewFile = !this.indexedPaths.has(normalizedPath);
          const isTextFile = this.contentIndexer.isTextFile(fullPath);

          // 检查文件修改时间是否发生变化
          let isModified = false;
          if (!isNewFile) {
            try {
              const stats = await fs.stat(fullPath);
              const currentModifiedTime = stats.mtime.toISOString().slice(0, 19).replace('T', ' ');
              const storedModifiedTime = this.indexedFileModifiedTimes.get(normalizedPath);
              if (currentModifiedTime !== storedModifiedTime) {
                isModified = true;
              }
            } catch {
              // 忽略
            }
          }

          if (isNewFile || isModified || isTextFile) {
            filesToIndex.push(fullPath);
            fileCount++;
            this.totalFiles++;

            // 达到批次大小时，批量索引
          if (filesToIndex.length >= batchSize) {
              await this.flushFileBatch(filesToIndex, batchSize);
          }
          }
        },
        {
          filter: async (entry) => {
            // 跳过目录名匹配的排除规则
            if (entry.isDirectory && this.shouldExcludeDir(entry.name)) {
              return false;
            }
            // 跳过路径匹配的排除规则
            if (this.shouldExcludePath(entry.fullPath)) {
              return false;
            }
            return true;
          },
          onError: (error, entryPath) => {
            if (entryPath) {
              console.warn(`[扫描] 遍历错误: ${entryPath}`, error.message);
            }
          },
          concurrency: this.concurrency
        }
      );

      // 处理剩余文件
      if (filesToIndex.length > 0) {
        await this.flushFileBatch(filesToIndex, batchSize);
      }
    } catch (error) {
      console.warn(`[扫描] 无法读取目录: ${dirPath}`, error);
    }

    return fileCount;
  }

  // 批量索引文件
  private async flushFileBatch(filesToIndex: string[], batchSize: number): Promise<void> {
    while (filesToIndex.length > 0 && this.isIndexing) {
      const currentConcurrency = await this.getAdaptiveConcurrency();
      const batch = filesToIndex.splice(0, currentConcurrency);

      await Promise.all(
        batch.map(async (filePath) => {
          this.currentPath = filePath;

          try {
            await this.indexFile(filePath);
            this.indexedCount++;
          } catch {
            console.warn(`[扫描] 跳过无法访问的文件: ${filePath}`);
          }
        })
      );

      // 每 100 个文件报告一次进度
      if (this.indexedCount % batchSize === 0 && this.onProgress) {
        const progressPayload = {
          progress: this.totalFiles > 0 ? this.indexedCount / this.totalFiles : 0,
          currentPath: this.currentPath,
          currentFile: this.indexedCount,
          totalFiles: this.totalFiles
        };
        this.onProgress(progressPayload);
        publishIndexingProgress({
          isIndexing: true,
          ...progressPayload,
          event: 'progress',
          timestamp: Date.now()
        });
      }
    }
  }

  // 索引单个文件
  private async indexFile(filePath: string): Promise<void> {
    try {
      const stats = await fs.stat(filePath);

      // 确保是文件而不是目录
      if (!stats.isFile()) {
        console.warn(`[扫描] 不是文件: ${filePath}`);
        return;
      }

      const ext = path.extname(filePath).toLowerCase().replace('.', '');
      const fileName = path.basename(filePath);
      let dirPath = path.dirname(filePath);

      // 调试日志
      if (fileName === 'config.json' || fileName === 'package.json' || fileName === 'tsconfig.json') {
        writeLog(`[indexFile] Processing ${fileName}:`);
        writeLog(`  filePath: ${filePath}`);
        writeLog(`  dirPath (raw): ${dirPath}`);
      }

      // 修复根目录路径格式：E: -> E:\
      if (dirPath.length === 2 && dirPath[1] === ':') {
        dirPath = dirPath + '\\';
      }

      // 再次调试
      if (fileName === 'config.json' || fileName === 'package.json' || fileName === 'tsconfig.json') {
        writeLog(`  dirPath (fixed): ${dirPath}`);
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

      const isText = this.contentIndexer.isTextFile(filePath);

      // 计算文件哈希（仅文本/代码类且 <=10MB，避免大量二进制文件触发 EMFILE）
      let hash = '';
      try {
        if (isText && stats.size <= MAX_HASH_SIZE_BYTES) {
          await this.waitForSlot('hash');
          try {
            const fileBuffer = await fs.readFile(filePath);
            hash = crypto.createHash('md5').update(fileBuffer).digest('hex');
          } finally {
            this.releaseSlot('hash');
          }
        }
      } catch (hashError) {
        const err = hashError as NodeJS.ErrnoException;
        if (err?.code === 'EMFILE') {
          this.markIoPressure();
        }
        console.warn(`[扫描] 计算哈希失败: ${filePath}:`, hashError);
        hash = '';
      }

      // 获取文件属性（Windows 系统）
      let isHidden = false;
      let isReadonly = false;
      let isSystem = false;
      let attributes = '';
      
      try {
        // 在 Windows 上使用 fs.constants 检查文件属性
        if (process.platform === 'win32') {
          // 检查是否为隐藏文件（通过文件名）
          if (fileName.startsWith('.')) {
            isHidden = true;
          }
          // 检查文件模式
          const mode = stats.mode;
          isReadonly = (mode & 0o200) === 0; // 检查写权限
        } else {
          // Unix/Linux 系统
          isHidden = fileName.startsWith('.');
          const mode = stats.mode;
          isReadonly = (mode & 0o200) === 0;
        }
        
        // 构建属性字符串
        const attrs = [];
        if (isHidden) attrs.push('隐藏');
        if (isReadonly) attrs.push('只读');
        if (isSystem) attrs.push('系统');
        attributes = attrs.join(',');
      } catch (attrError) {
        console.warn(`[扫描] 获取文件属性失败: ${filePath}:`, attrError);
      }

      const fileInfo: FileInfo = {
        name: fileName,
        path: dirPath,
        extension: ext,
        size: stats.size,
        created_time: formatDateTime(stats.birthtime),
        modified_time: formatDateTime(stats.mtime),
        accessed_time: formatDateTime(stats.atime),
        hash: hash,
        is_hidden: isHidden,
        is_readonly: isReadonly,
        is_system: isSystem,
        attributes: attributes
      };

      // 检查文件是否已存在
      const normalizedPath = path.normalize(filePath);
      const existingFileId = this.indexedFileIds.get(normalizedPath);
      let fileId: number;
      
      if (existingFileId) {
        // 文件已存在，更新信息
        fileId = existingFileId;
        console.log(`[扫描] 文件已存在: ${filePath}, ID=${fileId}`);
        try {
          await this.dbService.updateFile(existingFileId, fileInfo);
          console.log(`[扫描] 文件信息已更新: ${filePath}`);
        } catch (updateError) {
          console.warn(`[扫描] 更新文件失败: ${filePath}:`, updateError);
        }
      } else {
        // 新文件，保存到数据库
        fileId = await this.dbService.addFile(fileInfo);
        console.log(`[扫描] 新增文件: ${filePath}, ID=${fileId}`);
      }

      // 仅文本/代码类且小于 10MB 才做内容读取与索引
      console.log(`[扫描] 文件类型判断: ${filePath}, 文本文件=${isText}`);

      if (fileId > 0 && isText && stats.size <= MAX_CONTENT_INDEX_SIZE_BYTES) {
        try {
          // 检查是否已有内容索引
          const hasContent = await this.dbService.hasContentIndex(fileId);
          console.log(`[扫描] 内容索引状态: ${filePath}, 已索引=${hasContent}`);
          
          if (!hasContent) {
            await this.waitForSlot('content');
            try {
              await this.contentIndexer.indexFileContent(fileId, filePath);
            } finally {
              this.releaseSlot('content');
            }
          } else {
          }
        } catch (contentError) {
          console.warn(`[扫描] 内容索引失败: ${filePath}:`, contentError);
          // 内容索引失败不影响文件索引
        }
      } else if (fileId > 0 && isText && stats.size > MAX_CONTENT_INDEX_SIZE_BYTES) {
        console.log(`[扫描] 跳过大文本内容索引(>10MB): ${filePath}`);
      }
    } catch (error) {
      console.warn(`[扫描] 索引文件出错: ${filePath}:`, error);
      // 记录警告而不是抛出异常，确保索引过程继续执行
    }
  }
}
