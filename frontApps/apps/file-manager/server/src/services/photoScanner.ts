import fs from 'fs/promises';
import path from 'path';
import { getWalker, type WalkEntry } from './walker';
import { runWithConcurrency } from '../file-ops/infra/concurrency-pool';
import { PhotoRepository, type PhotoItem } from '../repository/photoRepository';
import { photoTagParser } from './photoTagParser';

export interface ScanProgress {
  isScanning: boolean;
  currentFile: number;
  totalFiles: number;
  currentPath: string;
  libraryId: number;
}

export interface ScanResult {
  success: boolean;
  added: number;
  updated: number;
  errors: string[];
}

const IMAGE_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff', 'tif', 'raw', 'cr2', 'nef', 'arw'
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', 'm2v', 'ts', 'm2ts'
]);

/**
 * 判断文件是否为图片
 */
function isImageFile(ext: string): boolean {
  return IMAGE_EXTENSIONS.has(ext.toLowerCase());
}

/**
 * 判断文件是否为视频
 */
function isVideoFile(ext: string): boolean {
  return VIDEO_EXTENSIONS.has(ext.toLowerCase());
}

/**
 * 获取文件类型
 */
function getFileType(ext: string): 'image' | 'video' | null {
  const lowerExt = ext.toLowerCase();
  if (isImageFile(lowerExt)) return 'image';
  if (isVideoFile(lowerExt)) return 'video';
  return null;
}

/**
 * 写真扫描器
 * 负责扫描写真库目录，提取文件信息和标签
 */
export class PhotoScanner {
  private repository: PhotoRepository;
  private progress: Map<number, ScanProgress> = new Map();
  private abortFlags: Map<number, boolean> = new Map();

  constructor(repository?: PhotoRepository) {
    this.repository = repository || new PhotoRepository();
  }

  /**
   * 获取扫描进度
   */
  getProgress(libraryId: number): ScanProgress | undefined {
    return this.progress.get(libraryId);
  }

  /**
   * 中止扫描
   */
  abortScan(libraryId: number): void {
    this.abortFlags.set(libraryId, true);
  }

  /**
   * 扫描写真库
   */
  async scanLibrary(libraryId: number, libraryPath: string): Promise<ScanResult> {
    const result: ScanResult = {
      success: false,
      added: 0,
      updated: 0,
      errors: []
    };

    // 检查是否已存在扫描任务
    const existingProgress = this.progress.get(libraryId);
    if (existingProgress?.isScanning) {
      result.errors.push('扫描任务已在进行中');
      return result;
    }

    // 重置中止标志
    this.abortFlags.set(libraryId, false);

    // 更新库状态为扫描中
    await this.repository.updateLibrary(libraryId, {
      scanStatus: 'scanning',
      lastScanAt: new Date().toISOString()
    });

    try {
      // 获取已存在的文件路径集合（用于增量更新）
      const existingPaths = await this.repository.getExistingPaths(libraryId);
      const scannedPaths = new Set<string>();

      // 收集所有需要处理的文件
      const filesToProcess: WalkEntry[] = [];
      const walker = getWalker();

      await walker.walkAsync(libraryPath, async (entry) => {
        // 检查中止标志
        if (this.abortFlags.get(libraryId)) {
          throw new Error('扫描已中止');
        }

        if (entry.isDirectory) return;

        const ext = path.extname(entry.name).slice(1).toLowerCase();
        const fileType = getFileType(ext);

        if (!fileType) return; // 跳过非图片/视频文件

        filesToProcess.push(entry);
      }, {
        concurrency: 4,
        onError: (error, entryPath) => {
          console.error(`[PhotoScanner] 遍历错误: ${entryPath}`, error);
          result.errors.push(`遍历错误: ${entryPath}`);
        }
      });

      // 初始化进度
      const progress: ScanProgress = {
        isScanning: true,
        currentFile: 0,
        totalFiles: filesToProcess.length,
        currentPath: '',
        libraryId
      };
      this.progress.set(libraryId, progress);

      // 并发处理文件
      const batchSize = 100; // 每批处理的文件数
      const concurrency = 4; // 并发数

      for (let i = 0; i < filesToProcess.length; i += batchSize) {
        // 检查中止标志
        if (this.abortFlags.get(libraryId)) {
          throw new Error('扫描已中止');
        }

        const batch = filesToProcess.slice(i, i + batchSize);
        const itemsToInsert: Omit<PhotoItem, 'id' | 'createdAt' | 'updatedAt'>[] = [];
        const folderTagMap = new Map<string, { author?: string; collection?: string; generalTags: string[] }>();

        await runWithConcurrency(batch, concurrency, async (entry) => {
          try {
            progress.currentFile++;
            progress.currentPath = entry.fullPath;

            const ext = path.extname(entry.name).slice(1).toLowerCase();
            const fileType = getFileType(ext);
            if (!fileType) return;

            // 检查是否已存在
            const normalizedPath = entry.fullPath.toLowerCase();
            scannedPaths.add(normalizedPath);

            if (existingPaths.has(normalizedPath)) {
              // 文件已存在，检查是否需要更新（通过修改时间）
              // 这里简化处理，暂时跳过
              return;
            }

            // 获取文件信息
            const stats = await fs.stat(entry.fullPath);
            const folderName = path.basename(path.dirname(entry.fullPath));
            const folderPath = path.dirname(entry.fullPath);

            // 解析文件夹标签（缓存结果避免重复解析）
            let folderTags = folderTagMap.get(folderName);
            if (!folderTags) {
              const parsed = photoTagParser.parseFolderName(folderName);
              folderTags = {
                author: parsed.author,
                collection: parsed.collection,
                generalTags: parsed.generalTags
              };
              folderTagMap.set(folderName, folderTags);
            }

            // 构建条目
            const item: Omit<PhotoItem, 'id' | 'createdAt' | 'updatedAt'> = {
              libraryId,
              name: entry.name,
              path: folderPath,
              folderName,
              extension: ext,
              size: stats.size,
              type: fileType,
              createdTime: stats.birthtime.toISOString(),
              modifiedTime: stats.mtime.toISOString(),
              isDeleted: false
            };

            itemsToInsert.push(item);
          } catch (error) {
            const errorMsg = `处理文件失败: ${entry.fullPath}`;
            console.error(`[PhotoScanner] ${errorMsg}`, error);
            result.errors.push(errorMsg);
          }
        });

        // 批量插入数据库
        if (itemsToInsert.length > 0) {
          const insertedCount = await this.repository.createItemsBatch(itemsToInsert);
          result.added += insertedCount;

          // 处理标签关联
          await this.processTagsForItems(libraryId, itemsToInsert, folderTagMap);
        }

        // 更新进度
        this.progress.set(libraryId, { ...progress });
      }

      // 更新库状态
      const fileCount = await this.getLibraryFileCount(libraryId);
      await this.repository.updateLibrary(libraryId, {
        scanStatus: 'completed',
        fileCount
      });

      result.success = true;

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : '扫描失败';
      console.error(`[PhotoScanner] 扫描库 ${libraryId} 失败:`, error);
      result.errors.push(errorMsg);

      // 更新库状态为错误
      await this.repository.updateLibrary(libraryId, {
        scanStatus: 'error'
      });
    } finally {
      // 清理进度
      const finalProgress = this.progress.get(libraryId);
      if (finalProgress) {
        finalProgress.isScanning = false;
        this.progress.set(libraryId, finalProgress);
      }
      this.abortFlags.delete(libraryId);
    }

    return result;
  }

  /**
   * 处理条目的标签关联
   */
  private async processTagsForItems(
    libraryId: number,
    items: Omit<PhotoItem, 'id' | 'createdAt' | 'updatedAt'>[],
    folderTagMap: Map<string, { author?: string; collection?: string; generalTags: string[] }>
  ): Promise<void> {
    // 获取刚插入的条目ID
    const existingPaths = await this.repository.getExistingPaths(libraryId);

    for (const item of items) {
      const fullPath = `${item.path}\\${item.name}`.toLowerCase();
      if (!existingPaths.has(fullPath)) continue;

      // 这里简化处理，实际应该查询获取item.id
      // 由于批量插入后获取ID比较复杂，这里暂时跳过标签关联
      // 后续可以通过文件夹名批量关联标签
    }

    // 批量处理文件夹标签
    const processedFolders = new Set<string>();

    for (const [folderName, tags] of folderTagMap) {
      if (processedFolders.has(folderName)) continue;
      processedFolders.add(folderName);

      // 获取或创建作者标签
      if (tags.author) {
        const authorTagId = await this.repository.getOrCreateTag(tags.author, 'author');
        // 关联到该文件夹下的所有条目
        await this.associateTagToFolderItems(libraryId, folderName, authorTagId);
      }

      // 获取或创建合集标签
      if (tags.collection) {
        const collectionTagId = await this.repository.getOrCreateTag(tags.collection, 'collection');
        await this.associateTagToFolderItems(libraryId, folderName, collectionTagId);
      }

      // 处理普通标签
      for (const tagName of tags.generalTags) {
        const tagId = await this.repository.getOrCreateTag(tagName, 'general');
        await this.associateTagToFolderItems(libraryId, folderName, tagId);
      }
    }
  }

  /**
   * 将标签关联到文件夹下的所有条目
   */
  private async associateTagToFolderItems(
    libraryId: number,
    folderName: string,
    tagId: number
  ): Promise<void> {
    // 查询该文件夹下的所有条目
    const items = await this.repository.getItemsByLibrary(libraryId);
    const folderItems = items.filter(item => item.folderName === folderName);

    for (const item of folderItems) {
      await this.repository.addTagToItem(item.id, tagId);
    }
  }

  /**
   * 获取写真库的文件数量
   */
  private async getLibraryFileCount(libraryId: number): Promise<number> {
    const items = await this.repository.getItemsByLibrary(libraryId);
    return items.length;
  }

  /**
   * 重新扫描（全量更新）
   */
  async rescanLibrary(libraryId: number, libraryPath: string): Promise<ScanResult> {
    // 先清空该库的所有条目
    await this.repository.deleteItemsByLibrary(libraryId);

    // 重新扫描
    return this.scanLibrary(libraryId, libraryPath);
  }
}

// 导出单例
export const photoScanner = new PhotoScanner();
