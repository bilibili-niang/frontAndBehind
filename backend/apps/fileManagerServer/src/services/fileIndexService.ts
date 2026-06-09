import { FileResult, SearchResult, FileCounts } from './fileService';
import { fileSequelizeRepo, fileThumbnailRepo } from '../repository/sequelize';
import { Op } from 'sequelize';

/**
 * file-index 域 Service
 * 负责文件索引相关的业务逻辑
 * 通过 FileSequelizeRepository 访问数据，不使用直接 SQL
 */
export class FileIndexService {
  /** 缩略图缓存（避免重复查询） */
  private thumbnailCache: Map<number, { url: string; width: number; height: number }> = new Map();
  /**
   * 搜索文件（分页）
   * 支持按文件名、扩展名、大小范围、目录路径筛选
   */
  async searchFiles(
    query: string,
    page: number,
    pageSize: number,
    options: {
      fileType?: string;
      minSize?: number;
      maxSize?: number;
      directoryPaths?: string[];
      directoryKeyword?: string;
      descs?: string;
      ascs?: string;
    } = {}
  ): Promise<SearchResult> {
    const filters: any = {};

    if (query) {
      filters.name = query;
    }

    if (options.fileType) {
      const extensions = this.getExtensionsByFileType(options.fileType);
      if (extensions.length > 0) {
        filters.extensionIn = extensions;
      } else {
        filters.extension = options.fileType.toLowerCase();
      }
    }

    if (options.minSize !== undefined || options.maxSize !== undefined) {
      filters.minSize = options.minSize;
      filters.maxSize = options.maxSize;
    }

    // 目录路径筛选：通过 path 前缀匹配
    if (options.directoryPaths && options.directoryPaths.length > 0) {
      filters.pathPrefixes = options.directoryPaths;
    }

    // 排序：descs/ascs 优先，兜底 modified_time DESC
    let sortBy: string | undefined
    let sortOrder: 'asc' | 'desc' = 'desc'
    const sortFieldMap: Record<string, string> = {
      'name': 'name',
      'size': 'size',
      'create_time': 'createdTime',
      'created_time': 'createdTime',
      'modify_time': 'modifiedTime',
      'modified_time': 'modifiedTime',
      'access_time': 'accessedTime',
      'accessed_time': 'accessedTime',
    }
    if (options.descs) {
      sortBy = sortFieldMap[options.descs] || undefined
      sortOrder = 'desc'
    } else if (options.ascs) {
      sortBy = sortFieldMap[options.ascs] || undefined
      sortOrder = 'asc'
    }

    const searchParams: any = { page, pageSize }
    if (sortBy) {
      searchParams.sortBy = sortBy
      searchParams.sortOrder = sortOrder
    } else {
      searchParams.sortBy = 'modifiedTime'
      searchParams.sortOrder = 'desc'
    }

    const result = await fileSequelizeRepo.searchFiles(filters, searchParams);

    // 批量查询缩略图信息
    const fileIds = result.records.map((m: any) => BigInt(m.id));
    const thumbnails = await this.getThumbnailsForFiles(fileIds);

    const files: FileResult[] = result.records.map((m: any) => {
      const fileResult = this.modelToResult(m);
      const thumbnail = thumbnails.get(Number(m.id));
      if (thumbnail) {
        fileResult.thumbnail = thumbnail;
      }
      return fileResult;
    });
    return { files, ...this.paginateMeta(result) };
  }

  /**
   * 批量获取文件的缩略图信息
   */
  private async getThumbnailsForFiles(
    fileIds: bigint[]
  ): Promise<Map<number, { url: string; width: number; height: number }>> {
    const result = new Map<number, { url: string; width: number; height: number }>();

    if (fileIds.length === 0) return result;

    try {
      const thumbnails = await fileThumbnailRepo.findByFileIds(fileIds);
      for (const thumb of thumbnails) {
        const fileId = Number(thumb.fileId);
        result.set(fileId, {
          url: `/api/files/thumbnail/${fileId}/image`,
          width: thumb.width,
          height: thumb.height
        });
      }
    } catch (error) {
      console.warn('[FileIndexService] 批量获取缩略图失败:', error);
    }

    return result;
  }

  /**
   * 按分类获取文件
   */
  async getFilesByCategory(
    category: string,
    page: number,
    pageSize: number,
    directoryPaths?: string[],
    directoryKeyword?: string
  ): Promise<SearchResult> {
    const filters: any = {};

    const extensions = this.getExtensionsByFileType(category);
    if (extensions.length > 0) {
      filters.extensionIn = extensions;
    } else {
      filters.extension = category.toLowerCase();
    }

    if (directoryKeyword) {
      filters.directoryKeyword = directoryKeyword;
    }

    if (directoryPaths && directoryPaths.length > 0) {
      filters.pathPrefixes = directoryPaths;
    }

    const searchParams: any = { page, pageSize, sortBy: 'name', sortOrder: 'asc' as const };

    const result = await fileSequelizeRepo.searchFiles(filters, searchParams);

    // 批量查询缩略图信息
    const fileIds = result.records.map((m: any) => BigInt(m.id));
    const thumbnails = await this.getThumbnailsForFiles(fileIds);

    const files: FileResult[] = result.records.map((m: any) => {
      const fileResult = this.modelToResult(m);
      const thumbnail = thumbnails.get(Number(m.id));
      if (thumbnail) {
        fileResult.thumbnail = thumbnail;
      }
      return fileResult;
    });
    return { files, ...this.paginateMeta(result) };
  }

  /**
   * 获取文件统计（按扩展名分类计数）
   */
  async getFileCounts(): Promise<FileCounts> {
    const repoResult = await fileSequelizeRepo.getFileCounts();

    const counts: FileCounts = {
      all: repoResult.total,
      image: 0,
      document: 0,
      code: 0,
      video: 0,
      audio: 0,
      archive: 0,
      executable: 0,
      other: 0
    };

    const categoryMap: Record<string, keyof FileCounts> = {
      'jpg,jpeg,png,gif,bmp,webp,svg,ico': 'image',
      'mp4,avi,mkv,mov,wmv,flv,webm': 'video',
      'mp3,wav,flac,aac,ogg,wma,m4a': 'audio',
      'pdf,doc,docx,xls,xlsx,ppt,pptx,txt,rtf,md': 'document',
      'js,ts,jsx,tsx,vue,html,css,scss,sass,less,json,xml,yaml,yml,py,java,c,cpp,h,hpp,cs,go,rs,rb,php': 'code',
      'zip,rar,7z,tar,gz,bz2,xz': 'archive',
      'exe,msi,bat,cmd,sh,appimage': 'executable'
    };

    for (const [extStr, categoryKey] of Object.entries(categoryMap)) {
      const exts = extStr.split(',');
      for (const ext of exts) {
        const count = repoResult.byExtension[ext] || 0;
        counts[categoryKey] += count;
      }
    }

    counts.other = counts.all - (
      counts.image + counts.document + counts.code +
      counts.video + counts.audio + counts.archive + counts.executable
    );
    if (counts.other < 0) counts.other = 0;

    return counts;
  }

  /**
   * 添加文件（用于 FileIndexer 索引）
   */
  async addFile(file: {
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
  }): Promise<number> {
    const instance = await fileSequelizeRepo.upsertFile({
      name: file.name,
      path: file.path,
      extension: file.extension,
      size: file.size,
      createdTime: new Date(file.created_time),
      modifiedTime: new Date(file.modified_time),
      accessedTime: new Date(file.accessed_time),
      hash: file.hash || null,
      isHidden: file.is_hidden,
      isReadonly: file.is_readonly,
      isSystem: file.is_system,
      attributes: file.attributes || null
    });
    return Number(instance.id);
  }

  /**
   * 更新文件信息（用于增量索引）
   */
  async updateFile(id: number, file: {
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
  }): Promise<void> {
    await fileSequelizeRepo.updateFile(BigInt(id), {
      name: file.name,
      path: file.path,
      extension: file.extension,
      size: file.size,
      createdTime: new Date(file.created_time),
      modifiedTime: new Date(file.modified_time),
      accessedTime: new Date(file.accessed_time),
      hash: file.hash || null,
      isHidden: file.is_hidden,
      isReadonly: file.is_readonly,
      isSystem: file.is_system,
      attributes: file.attributes || null
    });
  }

  /**
   * 删除文件
   */
  async deleteFile(id: number): Promise<boolean> {
    try {
      await fileSequelizeRepo.deleteFile(BigInt(id));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 获取所有已索引的文件路径（用于增量索引对比）
   */
  async getAllFilePaths(): Promise<Array<{ id: number; path: string; name: string; modified_time: string }>> {
    const items = await fileSequelizeRepo.getAllFilePaths();
    return items.map((item: any) => ({
      id: Number(item.id),
      path: item.path,
      name: item.name,
      modified_time: ''
    }));
  }

  /**
   * 获取目录建议（自动补全）
   */
  async getDirectorySuggestions(keyword: string, limit: number): Promise<string[]> {
    const kw = String(keyword || '').trim();
    if (!kw) return [];
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 10));

    // 先用 Repository 获取路径列表，再在内存中过滤
    const allPaths = await fileSequelizeRepo.getDirectorySuggestions();
    const matched = allPaths
      .filter((p: string) => p.includes(kw))
      .slice(0, safeLimit);

    // 提取目录部分（去掉文件名）
    const dirs = new Set<string>();
    for (const p of matched as string[]) {
      const lastSlash = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
      if (lastSlash > 0) {
        dirs.add(p.substring(0, lastSlash));
      }
    }
    return Array.from(dirs).slice(0, safeLimit);
  }

  // ==================== 私有方法 ====================

  /**
   * Sequelize Model → FileResult 转换
   */
  private modelToResult(m: any): FileResult {
    return {
      id: Number(m.id),
      name: String(m.name),
      path: String(m.path),
      extension: String(m.extension || ''),
      size: Number(m.size || 0),
      created_time: String(m.created_time || ''),
      modified_time: String(m.modified_time || ''),
      accessed_time: String(m.accessed_time || ''),
      hash: String(m.hash || ''),
      is_hidden: Boolean(m.is_hidden),
      is_readonly: Boolean(m.is_readonly),
      is_system: Boolean(m.is_system),
      attributes: String(m.attributes || '')
    };
  }

  /**
   * PaginatedResult → SearchResult 分页元数据
   */
  private paginateMeta(result: any): Pick<SearchResult, 'total' | 'totalPages' | 'currentPage'> {
    return {
      total: result.total,
      totalPages: result.totalPages,
      currentPage: result.currentPage
    };
  }

  private getExtensionsByFileType(fileType: string): string[] {
    const extMap: Record<string, string[]> = {
      image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'],
      video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'],
      audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
      document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'md'],
      code: ['js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'css', 'scss', 'sass', 'less', 'json', 'xml', 'yaml', 'yml', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php'],
      archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
      executable: ['exe', 'msi', 'bat', 'cmd', 'sh', 'appimage']
    };
    return extMap[String(fileType || '').toLowerCase()] || [];
  }
}
