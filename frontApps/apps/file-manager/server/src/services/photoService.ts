import { PhotoRepository, type PhotoLibrary, type PhotoItem, type PhotoTag, type PhotoQueryOptions, type PagedResult } from '../repository/photoRepository';
import { PhotoScanner, type ScanResult, type ScanProgress } from './photoScanner';
import fs from 'fs/promises';
import path from 'path';

export interface CreateLibraryInput {
  name: string;
  path: string;
}

export interface UpdateLibraryInput {
  name?: string;
  path?: string;
  isEnabled?: boolean;
}

export interface LibraryWithStats extends PhotoLibrary {
  folderCount: number;
  imageCount: number;
  videoCount: number;
}

/**
 * 写真服务
 * 业务逻辑层，协调 Repository 和 Scanner
 */
export class PhotoService {
  private repository: PhotoRepository;
  private scanner: PhotoScanner;

  constructor(repository?: PhotoRepository, scanner?: PhotoScanner) {
    this.repository = repository || new PhotoRepository();
    this.scanner = scanner || new PhotoScanner(this.repository);
  }

  // ==================== 写真库管理 ====================

  /**
   * 获取所有写真库
   */
  async getAllLibraries(): Promise<LibraryWithStats[]> {
    const libraries = await this.repository.getAllLibraries();

    const result: LibraryWithStats[] = [];
    for (const lib of libraries) {
      const items = await this.repository.getItemsByLibrary(lib.id);
      const folderNames = new Set(items.map(item => item.folderName));
      const imageCount = items.filter(item => item.type === 'image').length;
      const videoCount = items.filter(item => item.type === 'video').length;

      result.push({
        ...lib,
        folderCount: folderNames.size,
        imageCount,
        videoCount
      });
    }

    return result;
  }

  /**
   * 获取单个写真库
   */
  async getLibraryById(id: number): Promise<LibraryWithStats | null> {
    const library = await this.repository.getLibraryById(id);
    if (!library) return null;

    const items = await this.repository.getItemsByLibrary(id);
    const folderNames = new Set(items.map(item => item.folderName));
    const imageCount = items.filter(item => item.type === 'image').length;
    const videoCount = items.filter(item => item.type === 'video').length;

    return {
      ...library,
      folderCount: folderNames.size,
      imageCount,
      videoCount
    };
  }

  /**
   * 创建写真库
   */
  async createLibrary(input: CreateLibraryInput): Promise<{ success: boolean; id?: number; error?: string }> {
    try {
      // 验证路径是否存在
      const stats = await fs.stat(input.path).catch(() => null);
      if (!stats || !stats.isDirectory()) {
        return { success: false, error: '路径不存在或不是目录' };
      }

      // 检查路径是否已被使用
      const existing = await this.repository.getAllLibraries();
      const isPathUsed = existing.some(lib =>
        lib.path.toLowerCase() === input.path.toLowerCase()
      );
      if (isPathUsed) {
        return { success: false, error: '该路径已被其他写真库使用' };
      }

      const id = await this.repository.createLibrary({
        name: input.name,
        path: input.path,
        isEnabled: true,
        scanStatus: 'idle',
        lastScanAt: null,
        fileCount: 0
      });

      return { success: true, id };
    } catch (error) {
      console.error('[PhotoService] 创建写真库失败:', error);
      return { success: false, error: '创建失败' };
    }
  }

  /**
   * 更新写真库
   */
  async updateLibrary(id: number, input: UpdateLibraryInput): Promise<{ success: boolean; error?: string }> {
    try {
      // 如果更新路径，需要验证
      if (input.path) {
        const stats = await fs.stat(input.path).catch(() => null);
        if (!stats || !stats.isDirectory()) {
          return { success: false, error: '路径不存在或不是目录' };
        }

        // 检查路径冲突
        const existing = await this.repository.getAllLibraries();
        const isPathUsed = existing.some(lib =>
          lib.id !== id && lib.path.toLowerCase() === input.path!.toLowerCase()
        );
        if (isPathUsed) {
          return { success: false, error: '该路径已被其他写真库使用' };
        }
      }

      await this.repository.updateLibrary(id, input);
      return { success: true };
    } catch (error) {
      console.error('[PhotoService] 更新写真库失败:', error);
      return { success: false, error: '更新失败' };
    }
  }

  /**
   * 删除写真库
   */
  async deleteLibrary(id: number): Promise<{ success: boolean; error?: string }> {
    try {
      await this.repository.deleteLibrary(id);
      return { success: true };
    } catch (error) {
      console.error('[PhotoService] 删除写真库失败:', error);
      return { success: false, error: '删除失败' };
    }
  }

  // ==================== 扫描管理 ====================

  /**
   * 触发扫描
   */
  async scanLibrary(libraryId: number): Promise<ScanResult> {
    const library = await this.repository.getLibraryById(libraryId);
    if (!library) {
      return { success: false, added: 0, updated: 0, errors: ['写真库不存在'] };
    }

    // 检查路径是否仍然存在
    const stats = await fs.stat(library.path).catch(() => null);
    if (!stats || !stats.isDirectory()) {
      await this.repository.updateLibrary(libraryId, { scanStatus: 'error' });
      return { success: false, added: 0, updated: 0, errors: ['写真库路径不存在'] };
    }

    return this.scanner.scanLibrary(libraryId, library.path);
  }

  /**
   * 重新扫描（全量）
   */
  async rescanLibrary(libraryId: number): Promise<ScanResult> {
    const library = await this.repository.getLibraryById(libraryId);
    if (!library) {
      return { success: false, added: 0, updated: 0, errors: ['写真库不存在'] };
    }

    return this.scanner.rescanLibrary(libraryId, library.path);
  }

  /**
   * 获取扫描进度
   */
  getScanProgress(libraryId: number): ScanProgress | undefined {
    return this.scanner.getProgress(libraryId);
  }

  /**
   * 中止扫描
   */
  abortScan(libraryId: number): void {
    this.scanner.abortScan(libraryId);
  }

  // ==================== 条目查询 ====================

  /**
   * 分页查询写真条目
   */
  async queryItems(options: PhotoQueryOptions): Promise<PagedResult<PhotoItem>> {
    return this.repository.queryItems(options);
  }

  /**
   * 获取条目详情（含标签）
   */
  async getItemById(id: number) {
    return this.repository.getItemById(id);
  }

  /**
   * 获取写真库的所有条目
   */
  async getItemsByLibrary(libraryId: number): Promise<PhotoItem[]> {
    return this.repository.getItemsByLibrary(libraryId);
  }

  // ==================== 标签管理 ====================

  /**
   * 获取所有标签
   */
  async getAllTags(): Promise<PhotoTag[]> {
    return this.repository.getAllTags();
  }

  /**
   * 按类型获取标签
   */
  async getTagsByType(type: PhotoTag['type']): Promise<PhotoTag[]> {
    return this.repository.getTagsByType(type);
  }

  /**
   * 获取写真库的所有文件夹
   */
  async getLibraryFolders(libraryId: number): Promise<string[]> {
    return this.repository.getFoldersByLibrary(libraryId);
  }

  /**
   * 获取条目的标签
   */
  async getItemTags(photoId: number): Promise<PhotoTag[]> {
    return this.repository.getItemTags(photoId);
  }

  /**
   * 为条目添加标签
   */
  async addTagToItem(photoId: number, tagId: number): Promise<boolean> {
    return this.repository.addTagToItem(photoId, tagId);
  }

  /**
   * 从条目移除标签
   */
  async removeTagFromItem(photoId: number, tagId: number): Promise<boolean> {
    return this.repository.removeTagFromItem(photoId, tagId);
  }

  /**
   * 创建新标签
   */
  async createTag(name: string, type: PhotoTag['type'] = 'general'): Promise<{ success: boolean; id?: number; error?: string }> {
    try {
      const id = await this.repository.getOrCreateTag(name, type);
      return { success: true, id };
    } catch (error) {
      console.error('[PhotoService] 创建标签失败:', error);
      return { success: false, error: '创建标签失败' };
    }
  }

  // ==================== 统计信息 ====================

  /**
   * 获取全局统计
   */
  async getGlobalStats(): Promise<{
    libraryCount: number;
    totalFiles: number;
    imageCount: number;
    videoCount: number;
    tagCount: number;
  }> {
    const libraries = await this.repository.getAllLibraries();
    const tags = await this.repository.getAllTags();

    let totalFiles = 0;
    let imageCount = 0;
    let videoCount = 0;

    for (const lib of libraries) {
      const items = await this.repository.getItemsByLibrary(lib.id);
      totalFiles += items.length;
      imageCount += items.filter(item => item.type === 'image').length;
      videoCount += items.filter(item => item.type === 'video').length;
    }

    return {
      libraryCount: libraries.length,
      totalFiles,
      imageCount,
      videoCount,
      tagCount: tags.length
    };
  }
}

// 导出单例
export const photoService = new PhotoService();
