import path from 'path';
import fs from 'fs';
import initSqlJs from 'sql.js';
import { createSqlJsConfig } from '../utils/sqljs.ts';
import { getDatabasePath as getRuntimeDatabasePath } from './storagePaths';
import { FileResult, SearchResult, FileCounts } from './fileService';
import type { VideoThumbnailResult } from './videoThumbnailService';
import {
  initializeDatabase as initializeDatabaseSchema,
  migrateExcludeRules
} from './databaseInit.ts';

export class DatabaseService {
  private static sharedDb: any = null;
  private static sharedSQL: any = null;
  private static sharedDbPath = '';
  private static initPromise: Promise<void> | null = null;

  private db: any = null;
  private SQL: any = null;
  private dbPath: string = '';
  private saveTimer: NodeJS.Timeout | null = null;
  private saveScheduled: boolean = false;
  private readonly saveDebounceMs: number = 200;

  constructor() {
    this.initializeDatabase();
  }

  /**
   * 初始化SQLite数据库连接
   * 使用sql.js (纯JavaScript SQLite实现)
   */
  private async initializeDatabase() {
    if (DatabaseService.sharedDb && DatabaseService.sharedSQL && DatabaseService.sharedDbPath) {
      this.db = DatabaseService.sharedDb;
      this.SQL = DatabaseService.sharedSQL;
      this.dbPath = DatabaseService.sharedDbPath;
      return;
    }

    if (DatabaseService.initPromise) {
      await DatabaseService.initPromise;
      this.db = DatabaseService.sharedDb;
      this.SQL = DatabaseService.sharedSQL;
      this.dbPath = DatabaseService.sharedDbPath;
      return;
    }

    DatabaseService.initPromise = (async () => {
    /**
     * 确定数据库文件存储位置
     * 开发环境: server/data/superutils.db
     * 生产环境: Electron用户数据目录
     */
      this.dbPath = getRuntimeDatabasePath();

    // 确保目录存在
    const dbDir = path.dirname(this.dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    try {
      // 初始化 sql.js
      this.SQL = await initSqlJs(createSqlJsConfig());
      
      // 如果数据库文件已存在,则读取它
      if (fs.existsSync(this.dbPath)) {
        const fileBuffer = fs.readFileSync(this.dbPath);
        this.db = new this.SQL.Database(fileBuffer);
        // 迁移：补充缺失的默认排除规则
        const beforeCountResult = this.db.exec('SELECT COUNT(*) FROM index_exclude_rules');
        const beforeCount = Number(beforeCountResult?.[0]?.values?.[0]?.[0] || 0);
        const migrateResult = await migrateExcludeRules(this.db);
        const afterCountResult = this.db.exec('SELECT COUNT(*) FROM index_exclude_rules');
        const afterCount = Number(afterCountResult?.[0]?.values?.[0]?.[0] || 0);
        console.log(`[DB Init] exclude_rules before=${beforeCount}, inserted=${migrateResult.inserted}, after=${afterCount}, dbPath=${this.dbPath}`);
        // 无损兜底：即使 migrate 内部 rename 持久化失败，也用当前进程的 DB 快照直接覆盖写入
        // 这样不需要删库，也能把默认规则注入持久化
        this.saveDatabase();
      } else {
        // 创建新数据库并初始化表结构
        this.db = await initializeDatabaseSchema();
      }

      DatabaseService.sharedDb = this.db;
      DatabaseService.sharedSQL = this.SQL;
      DatabaseService.sharedDbPath = this.dbPath;
    } catch (error) {
      console.error('[DatabaseService] Failed to initialize database:', error);
      throw error;
    }
    })();

    try {
      await DatabaseService.initPromise;
      this.db = DatabaseService.sharedDb;
      this.SQL = DatabaseService.sharedSQL;
      this.dbPath = DatabaseService.sharedDbPath;
    } finally {
      DatabaseService.initPromise = null;
    }
  }

  /**
   * 保存数据库到文件（异步 debounce）
   */
  private saveDatabase(): void {
    if (!this.db) return;

    this.saveScheduled = true;
    if (this.saveTimer) return;

    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      if (!this.saveScheduled) return;
      this.saveScheduled = false;
      try {
        const data = this.db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(this.dbPath, buffer);
      } catch (error) {
        console.error('[DatabaseService] Failed to save database:', error);
      }
    }, this.saveDebounceMs);
  }

  /**
   * 同步强制保存数据库到文件（用于子进程退出前确保数据落盘）
   */
  flushSync(): void {
    if (!this.db) return;

    // 取消 pending 的异步保存定时器
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }

    this.saveScheduled = false;
    try {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(this.dbPath, buffer);
      console.log('[DatabaseService] Database flushed synchronously:', this.dbPath);
    } catch (error) {
      console.error('[DatabaseService] Failed to flush database:', error);
    }
  }

  /**
   * 从磁盘重新加载数据库（子进程写入后，主进程需要重新加载才能看到新数据）
   */
  reloadFromDisk(): void {
    if (!this.SQL || !this.dbPath) {
      console.warn('[DatabaseService] Cannot reload: SQL or dbPath not initialized');
      return;
    }
    try {
      if (fs.existsSync(this.dbPath)) {
        const fileBuffer = fs.readFileSync(this.dbPath);
        this.db = new this.SQL.Database(fileBuffer);
        DatabaseService.sharedDb = this.db;
        console.log('[DatabaseService] Database reloaded from disk:', this.dbPath);
      } else {
        console.warn('[DatabaseService] Database file not found for reload:', this.dbPath);
      }
    } catch (error) {
      console.error('[DatabaseService] Failed to reload database:', error);
    }
  }

  private getDatabaseFileSize(): number {
    try {
      if (!this.dbPath || !fs.existsSync(this.dbPath)) return 0;
      return fs.statSync(this.dbPath).size;
    } catch {
      return 0;
    }
  }

  private getTableCount(tableName: string): number {
    const result = this.db.exec(`SELECT COUNT(*) FROM ${tableName}`);
    return result[0]?.values?.[0]?.[0] || 0;
  }

  private getLastIndexedTime(): string | null {
    const result = this.db.exec('SELECT MAX(modified_time) FROM files');
    const value = result?.[0]?.values?.[0]?.[0];
    return value ? String(value) : null;
  }

  private getExtensionsByFileType(fileType: string): string[] {
    const extMap: Record<string, string[]> = {
      image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'],
      video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'],
      audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
      document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'md'],
      code: ['js', 'ts', 'jsx', 'tsx', 'vue', 'html', 'css', 'scss', 'json', 'xml', 'yaml', 'yml', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb', 'php'],
      archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
      executable: ['exe', 'msi', 'bat', 'cmd', 'sh', 'appimage']
    };
    return extMap[String(fileType || '').toLowerCase()] || [];
  }

  async getDatabaseStats(): Promise<{
    dbPath: string;
    fileSizeBytes: number;
    fileSizeMB: number;
    tableCounts: Record<string, number>;
    lastIndexed: string | null;
  }> {
    await this.ready();

    const tableNames = [
      'files',
      'file_contents',
      'search_history',
      'debug_logs',
      'calculator_history',
      'qrcode_history',
      'file_access_history'
    ];

    const tableCounts: Record<string, number> = {};
    for (const tableName of tableNames) {
      tableCounts[tableName] = this.getTableCount(tableName);
    }

    const fileSizeBytes = this.getDatabaseFileSize();
    return {
      dbPath: this.dbPath,
      fileSizeBytes,
      fileSizeMB: Number((fileSizeBytes / 1024 / 1024).toFixed(2)),
      tableCounts,
      lastIndexed: this.getLastIndexedTime()
    };
  }

  async maintainDatabase(options?: {
    searchHistoryLimit?: number;
    debugLogsLimit?: number;
    calculatorHistoryLimit?: number;
    qrcodeHistoryLimit?: number;
    fileAccessHistoryLimit?: number;
    vacuum?: boolean;
  }): Promise<{
    removedRows: number;
    removedByTable: Record<string, number>;
    beforeSizeBytes: number;
    afterSizeBytes: number;
    beforeSizeMB: number;
    afterSizeMB: number;
    vacuumExecuted: boolean;
  }> {
    await this.ready();

    const normalized = {
      searchHistoryLimit: options?.searchHistoryLimit ?? 1000,
      debugLogsLimit: options?.debugLogsLimit ?? 2000,
      calculatorHistoryLimit: options?.calculatorHistoryLimit ?? 500,
      qrcodeHistoryLimit: options?.qrcodeHistoryLimit ?? 500,
      fileAccessHistoryLimit: options?.fileAccessHistoryLimit ?? 1000,
      vacuum: options?.vacuum !== false
    };

    const beforeSizeBytes = this.getDatabaseFileSize();
    const removedByTable: Record<string, number> = {};

    const trimTable = (tableName: string, timeColumn: string, keepLimit: number): number => {
      const before = this.getTableCount(tableName);
      if (keepLimit <= 0) {
        this.db.run(`DELETE FROM ${tableName}`);
      } else {
        this.db.run(
          `DELETE FROM ${tableName} WHERE id NOT IN (SELECT id FROM ${tableName} ORDER BY ${timeColumn} DESC LIMIT ?)`,
          [keepLimit]
        );
      }
      const after = this.getTableCount(tableName);
      return Math.max(before - after, 0);
    };

    removedByTable.search_history = trimTable('search_history', 'created_at', normalized.searchHistoryLimit);
    removedByTable.debug_logs = trimTable('debug_logs', 'created_at', normalized.debugLogsLimit);
    removedByTable.calculator_history = trimTable('calculator_history', 'created_at', normalized.calculatorHistoryLimit);
    removedByTable.qrcode_history = trimTable('qrcode_history', 'created_at', normalized.qrcodeHistoryLimit);
    removedByTable.file_access_history = trimTable('file_access_history', 'accessed_at', normalized.fileAccessHistoryLimit);

    if (normalized.vacuum) {
      this.db.run('VACUUM');
    }

    this.saveDatabase();

    const afterSizeBytes = this.getDatabaseFileSize();
    const removedRows = Object.values(removedByTable).reduce((sum, count) => sum + count, 0);

    return {
      removedRows,
      removedByTable,
      beforeSizeBytes,
      afterSizeBytes,
      beforeSizeMB: Number((beforeSizeBytes / 1024 / 1024).toFixed(2)),
      afterSizeMB: Number((afterSizeBytes / 1024 / 1024).toFixed(2)),
      vacuumExecuted: normalized.vacuum
    };
  }

  /**
   * 等待数据库初始化完成
   */
  async ready(): Promise<void> {
    while (!this.db) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  /**
   * 获取数据库实例
   */
  getDb(): any {
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    return this.db;
  }

  // ==================== 文件操作方法 ====================

  private buildDirectoryWhereClause(directoryPaths?: string[]): { clause: string; params: string[] } {
    const normalized = (directoryPaths || [])
      .map((item) => String(item || '').trim())
      .filter(Boolean);

    if (normalized.length === 0) {
      return { clause: '', params: [] };
    }

    const sub = normalized.map(() => '(path = ? OR path LIKE ?)').join(' OR ');
    return {
      clause: `(${sub})`,
      params: normalized.flatMap((item) => {
        const clean = item.replace(/[\\/]+$/, '');
        let prefix = '';
        // Windows 盘符根路径：C: -> C:\
        if (/^[a-zA-Z]:$/.test(clean)) {
          prefix = `${clean}%`;
        } else if (clean.includes('\\')) {
          // 目录路径统一追加分隔符后做前缀匹配
          prefix = `${clean}\\%`;
        } else if (clean.includes('/')) {
          prefix = `${clean}/%`;
        } else {
          // 兜底：未知格式按 Windows 风格处理
          prefix = `${clean}\\%`;
        }
        return [clean, prefix];
      })
    };
  }

  /**
   * 搜索文件
   */
  async searchFiles(
    query: string,
    page: number,
    pageSize: number,
    options: {
      searchContent?: boolean;
      fileType?: string;
      extensions?: string[];
      minSize?: number;
      maxSize?: number;
      sizeEq?: number;
      directoryPaths?: string[];
      directoryKeyword?: string;
      excludeDirectoryPaths?: string[];
    } = {}
  ): Promise<SearchResult> {
    await this.ready();
    
    const offset = (page - 1) * pageSize;
    
    let whereClause = '';
    const params: any[] = [];
    
    if (query) {
      whereClause += 'WHERE name LIKE ?';
      params.push(`%${query}%`);
    }
    
    if (options.fileType) {
      const extensions = this.getExtensionsByFileType(options.fileType);
      if (extensions.length > 0) {
        const placeholders = extensions.map(() => '?').join(', ');
        whereClause += (whereClause ? ' AND' : 'WHERE') + ` extension IN (${placeholders})`;
        params.push(...extensions);
      } else {
        whereClause += (whereClause ? ' AND' : 'WHERE') + ' extension = ?';
        params.push(String(options.fileType).toLowerCase());
      }
    }

    if (Array.isArray(options.extensions) && options.extensions.length > 0) {
      const normalizedExtensions = Array.from(new Set(
        options.extensions
          .map((item) => String(item || '').trim().toLowerCase().replace(/^\./, ''))
          .filter(Boolean)
      ));

      if (normalizedExtensions.length > 0) {
        const placeholders = normalizedExtensions.map(() => '?').join(', ');
        whereClause += (whereClause ? ' AND' : 'WHERE') + ` extension IN (${placeholders})`;
        params.push(...normalizedExtensions);
      }
    }
    
    if (options.sizeEq !== undefined) {
      whereClause += (whereClause ? ' AND' : 'WHERE') + ' size = ?';
      params.push(options.sizeEq);
    }

    if (options.minSize !== undefined) {
      whereClause += (whereClause ? ' AND' : 'WHERE') + ' size >= ?';
      params.push(options.minSize);
    }
    
    if (options.maxSize !== undefined) {
      whereClause += (whereClause ? ' AND' : 'WHERE') + ' size <= ?';
      params.push(options.maxSize);
    }

    const dirWhere = this.buildDirectoryWhereClause(options.directoryPaths);
    if (dirWhere.clause) {
      whereClause += (whereClause ? ' AND ' : 'WHERE ') + dirWhere.clause;
      params.push(...dirWhere.params);
    }

    const directoryKeyword = String(options.directoryKeyword || '').trim();
    if (directoryKeyword) {
      whereClause += (whereClause ? ' AND ' : 'WHERE ') + 'path LIKE ?';
      params.push(`%${directoryKeyword}%`);
    }

    const excludeDirWhere = this.buildDirectoryWhereClause(options.excludeDirectoryPaths);
    if (excludeDirWhere.clause) {
      whereClause += (whereClause ? ' AND NOT (' : 'WHERE NOT (') + `${excludeDirWhere.clause})`;
      params.push(...excludeDirWhere.params);
    }

    // 查询数据
    const rows = this.db.exec(
      `SELECT * FROM files ${whereClause} ORDER BY modified_time DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    
    const files = rows[0]?.values.map((row: any[]) => ({
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      created_time: row[5],
      modified_time: row[6],
      accessed_time: row[7],
      hash: row[8],
      is_hidden: Boolean(row[9]),
      is_readonly: Boolean(row[10]),
      is_system: Boolean(row[11]),
      attributes: row[12]
    })) || [];
    const filesWithThumbnails = await this.attachVideoThumbnails(files);

    // 获取总数
    const countResult = this.db.exec(
      `SELECT COUNT(*) as total FROM files ${whereClause}`,
      params
    );
    const total = countResult[0]?.values[0][0] || 0;

    return {
      success: true,
      files: filesWithThumbnails,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      currentPage: page
    };
  }

  /**
   * 根据ID获取文件
   */
  async getFileById(id: number): Promise<FileResult | null> {
    await this.ready();
    
    const result = this.db.exec('SELECT * FROM files WHERE id = ?', [id]);
    const row = result[0]?.values[0];
    
    if (!row) return null;
    
    const thumbnail = await this.getVideoThumbnailByFileId(id);

    return {
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      created_time: row[5],
      modified_time: row[6],
      accessed_time: row[7],
      hash: row[8],
      is_hidden: Boolean(row[9]),
      is_readonly: Boolean(row[10]),
      is_system: Boolean(row[11]),
      attributes: row[12],
      thumbnail
    };
  }

  /**
   * 获取视频封面
   */
  async getVideoThumbnailByFileId(fileId: number): Promise<FileResult['thumbnail']> {
    await this.ready();

    const result = this.db.exec(
      `SELECT thumbnail_url, width, height
       FROM file_thumbnails
       WHERE file_id = ? AND type = 'video'
       LIMIT 1`,
      [fileId]
    );

    const row = result[0]?.values?.[0];
    if (!row) return null;

    return {
      url: String(row[0] || ''),
      width: Number(row[1] || 0),
      height: Number(row[2] || 0)
    };
  }

  /**
   * 批量补充视频封面
   */
  async attachVideoThumbnails(files: FileResult[]): Promise<FileResult[]> {
    if (!files.length) return files;

    const videoFiles = files.filter((file) => {
      const ext = String(file.extension || '').toLowerCase();
      return ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm', 'm4v', 'mpg', 'mpeg', 'm2v', 'ts', 'm2ts'].includes(ext);
    });

    if (videoFiles.length === 0) return files;

    const result = this.db.exec(
      `SELECT file_id, thumbnail_url, width, height
       FROM file_thumbnails
       WHERE type = 'video' AND file_id IN (${videoFiles.map(() => '?').join(',')})`,
      videoFiles.map((file) => file.id)
    );

    const thumbnailMap = new Map<number, NonNullable<FileResult['thumbnail']>>();
    for (const row of result[0]?.values || []) {
      thumbnailMap.set(Number(row[0]), {
        url: String(row[1] || ''),
        width: Number(row[2] || 0),
        height: Number(row[3] || 0)
      });
    }

    return files.map((file) => ({
      ...file,
      thumbnail: thumbnailMap.get(file.id) || null
    }));
  }

  /**
   * 保存或更新视频封面
   */
  async upsertVideoThumbnail(fileId: number, thumbnail: VideoThumbnailResult): Promise<void> {
    await this.ready();

    this.db.run(
      `INSERT OR REPLACE INTO file_thumbnails (file_id, type, thumbnail_path, thumbnail_url, width, height, updated_at)
       VALUES (?, 'video', ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [fileId, thumbnail.thumbnailPath, thumbnail.thumbnailUrl, thumbnail.width || 0, thumbnail.height || 0]
    );

    this.saveDatabase();
  }

  /**
   * 添加文件（用于 FileIndexer）
   * @param file - 文件信息
   * @returns 新插入文件的 ID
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
    await this.ready();

    this.db.run(
      `INSERT INTO files
       (name, path, extension, size, created_time, modified_time, accessed_time, hash, is_hidden, is_readonly, is_system, attributes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        file.name,
        file.path,
        file.extension,
        file.size,
        file.created_time,
        file.modified_time,
        file.accessed_time,
        file.hash,
        file.is_hidden ? 1 : 0,
        file.is_readonly ? 1 : 0,
        file.is_system ? 1 : 0,
        file.attributes
      ]
    );

    // 获取插入的 ID
    const result = this.db.exec('SELECT last_insert_rowid()');
    const fileId = result[0]?.values[0][0];

    this.saveDatabase();
    return fileId;
  }

  /**
   * 更新文件信息（用于增量索引）
   * @param id - 文件ID
   * @param file - 文件信息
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
    await this.ready();

    this.db.run(
      `UPDATE files SET
       name = ?, path = ?, extension = ?, size = ?,
       created_time = ?, modified_time = ?, accessed_time = ?,
       hash = ?, is_hidden = ?, is_readonly = ?, is_system = ?, attributes = ?
       WHERE id = ?`,
      [
        file.name,
        file.path,
        file.extension,
        file.size,
        file.created_time,
        file.modified_time,
        file.accessed_time,
        file.hash,
        file.is_hidden ? 1 : 0,
        file.is_readonly ? 1 : 0,
        file.is_system ? 1 : 0,
        file.attributes,
        id
      ]
    );

    this.saveDatabase();
  }

  /**
   * 获取所有已索引的文件路径（用于增量索引）
   * @returns 文件路径列表，包含 id, path, name, modified_time
   */
  async getAllFilePaths(): Promise<Array<{ id: number; path: string; name: string; modified_time: string }>> {
    await this.ready();

    const result = this.db.exec(
      'SELECT id, path, name, modified_time FROM files'
    );

    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      path: row[1],
      name: row[2],
      modified_time: row[3]
    })) || [];
  }

  async getAllFilesForDedup(): Promise<Array<{ id: number; name: string; path: string; size: number; hash: string; modified_time: string; created_time: string }>> {
    await this.ready();
    const result = this.db.exec('SELECT id, name, path, size, hash, modified_time, created_time FROM files');
    return result[0]?.values.map((row: any[]) => ({
      id: Number(row[0]),
      name: String(row[1] || ''),
      path: String(row[2] || ''),
      size: Number(row[3] || 0),
      hash: String(row[4] || ''),
      modified_time: String(row[5] || ''),
      created_time: String(row[6] || '')
    })) || [];
  }

  /**
   * 获取启用的排除规则
   * @returns 启用的排除规则列表
   */
  async getEnabledExcludeRules(): Promise<Array<{
    rule_type: string;
    pattern: string;
    is_regex: boolean;
  }>> {
    await this.ready();

    const result = this.db.exec(
      'SELECT rule_type, pattern, is_regex FROM index_exclude_rules WHERE is_enabled = 1'
    );

    return result[0]?.values.map((row: any[]) => ({
      rule_type: row[0],
      pattern: row[1],
      is_regex: Boolean(row[2])
    })) || [];
  }

  /**
   * 检查文件是否已有内容索引
   * @param fileId - 文件 ID
   * @returns 是否已有内容索引
   */
  async hasContentIndex(fileId: number): Promise<boolean> {
    await this.ready();

    const result = this.db.exec(
      'SELECT COUNT(*) FROM file_contents WHERE file_id = ?',
      [fileId]
    );

    return (result[0]?.values[0][0] || 0) > 0;
  }

  /**
   * 保存文件内容索引
   * @param fileId - 文件 ID
   * @param content - 文件内容
   * @param preview - 内容预览
   */
  async saveFileContent(fileId: number, content: string, preview: string): Promise<void> {
    await this.ready();

    this.db.run(
      `INSERT OR REPLACE INTO file_contents (file_id, content, content_preview, indexed_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
      [fileId, content, preview]
    );

    this.saveDatabase();
  }

  /**
   * 搜索文件内容
   * @param keyword - 搜索关键词
   * @param page - 页码
   * @param pageSize - 每页数量
   * @returns 搜索结果
   */
  async searchFileContent(
    keyword: string,
    page: number = 1,
    pageSize: number = 50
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
    await this.ready();

    const offset = (page - 1) * pageSize;

    // 搜索匹配的文件
    const searchResult = this.db.exec(
      `SELECT f.id, f.name, f.path, f.extension, f.size, f.modified_time,
              fc.content_preview,
              (LENGTH(fc.content) - LENGTH(REPLACE(LOWER(fc.content), LOWER(?), ''))) / LENGTH(?) as match_count
       FROM files f
       JOIN file_contents fc ON f.id = fc.file_id
       WHERE LOWER(fc.content) LIKE LOWER(?)
       ORDER BY match_count DESC, f.modified_time DESC
       LIMIT ? OFFSET ?`,
      [keyword, keyword, `%${keyword}%`, pageSize, offset]
    );

    // 获取总数
    const countResult = this.db.exec(
      `SELECT COUNT(*) FROM file_contents fc
       JOIN files f ON f.id = fc.file_id
       WHERE LOWER(fc.content) LIKE LOWER(?)`,
      [`%${keyword}%`]
    );

    const total = countResult[0]?.values[0][0] || 0;
    const totalPages = Math.ceil(total / pageSize);

    const results = searchResult[0]?.values.map((row: any) => ({
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      modified_time: row[5],
      contentPreview: row[6] || '',
      matchCount: row[7] || 0
    })) || [];

    return {
      success: true,
      results,
      total,
      totalPages,
      currentPage: page
    };
  }

  /**
   * 插入或更新文件
   */
  async upsertFile(file: Omit<FileResult, 'id' | 'created_at' | 'updated_at'>): Promise<number> {
    await this.ready();
    
    // 先尝试插入
    try {
      this.db.run(
        `INSERT OR IGNORE INTO files 
         (name, path, extension, size, created_time, modified_time, accessed_time, hash, is_hidden, is_readonly, is_system, attributes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          file.name,
          file.path,
          file.extension,
          file.size,
          file.created_time,
          file.modified_time,
          file.accessed_time,
          file.hash,
          file.is_hidden ? 1 : 0,
          file.is_readonly ? 1 : 0,
          file.is_system ? 1 : 0,
          file.attributes
        ]
      );
      
      // 获取最后插入的ID
      const insertId = this.db.exec("SELECT last_insert_rowid()");
      const id = insertId[0].values[0][0];
      
      if (id > 0) {
        this.saveDatabase();
        return id;
      }
      
      // 如果因为UNIQUE冲突导致插入失败,则执行UPDATE
      this.db.run(
        `UPDATE files SET
         size = ?, modified_time = ?, accessed_time = ?, hash = ?,
         is_hidden = ?, is_readonly = ?, is_system = ?, attributes = ?
         WHERE path = ? AND name = ?`,
        [
          file.size,
          file.modified_time,
          file.accessed_time,
          file.hash,
          file.is_hidden ? 1 : 0,
          file.is_readonly ? 1 : 0,
          file.is_system ? 1 : 0,
          file.attributes,
          file.path,
          file.name
        ]
      );
      
      // 获取更新后的记录ID
      const updateResult = this.db.exec(
        'SELECT id FROM files WHERE path = ? AND name = ?',
        [file.path, file.name]
      );
      const updatedId = updateResult[0].values[0][0];
      
      this.saveDatabase();
      return updatedId;
      
    } catch (error) {
      console.error('[upsertFile] Error:', error);
      throw error;
    }
  }

  /**
   * 删除文件
   */
  async deleteFile(id: number): Promise<boolean> {
    await this.ready();

    this.db.run('DELETE FROM file_contents WHERE file_id = ?', [id]);
    this.db.run('DELETE FROM file_thumbnails WHERE file_id = ?', [id]);
    this.db.run('DELETE FROM files WHERE id = ?', [id]);
    this.saveDatabase();
    return true; // sql.js 不返回影响行数
  }

  // ==================== 搜索历史操作 ====================

  /**
   * 保存搜索历史
   */
  async saveSearchHistory(query: string, searchType: string, resultCount: number): Promise<void> {
    await this.ready();
    
    this.db.run(
      'INSERT INTO search_history (query, search_type, result_count) VALUES (?, ?, ?)',
      [query, searchType, resultCount]
    );
    this.saveDatabase();
  }

  /**
   * 获取搜索历史
   */
  async getSearchHistory(limit: number = 20, type?: string): Promise<any[]> {
    await this.ready();
    
    let sql = 'SELECT id, query, search_type, result_count, created_at FROM search_history';
    const params: any[] = [];

    if (type) {
      sql += ' WHERE search_type = ?';
      params.push(type);
    }

    sql += ' ORDER BY created_at DESC LIMIT ?';
    const limitInt = parseInt(String(limit), 10) || 20;
    params.push(limitInt);

    const result = this.db.exec(sql, params);
    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      query: row[1],
      search_type: row[2],
      result_count: row[3],
      created_at: row[4]
    })) || [];
  }

  /**
   * 删除搜索历史
   */
  async deleteSearchHistory(id: number): Promise<number> {
    await this.ready();
    
    this.db.run('DELETE FROM search_history WHERE id = ?', [id]);
    this.saveDatabase();
    return 1; // sql.js 假设成功删除
  }

  /**
   * 清除所有搜索历史
   */
  async clearSearchHistory(): Promise<void> {
    await this.ready();

    this.db.run('DELETE FROM search_history');
    this.saveDatabase();
  }

  // ==================== 排除规则操作 ====================

  /**
   * 获取所有排除规则
   */
  async getExcludeRules(): Promise<any[]> {
    await this.ready();

    const result = this.db.exec(
      'SELECT id, rule_type, pattern, description, is_regex, is_enabled, priority, created_at, updated_at FROM index_exclude_rules ORDER BY priority DESC, created_at DESC'
    );

    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      rule_type: row[1],
      pattern: row[2],
      description: row[3],
      is_regex: row[4],
      is_enabled: row[5],
      priority: row[6],
      created_at: row[7],
      updated_at: row[8]
    })) || [];
  }

  /**
   * 添加排除规则
   */
  async addExcludeRule(rule: {
    rule_type: string;
    pattern: string;
    description?: string;
    is_regex?: boolean;
    priority?: number;
  }): Promise<number> {
    await this.ready();

    this.db.run(
      'INSERT INTO index_exclude_rules (rule_type, pattern, description, is_regex, priority) VALUES (?, ?, ?, ?, ?)',
      [rule.rule_type, rule.pattern, rule.description || '', rule.is_regex ? 1 : 0, rule.priority || 0]
    );

    const insertId = this.db.exec("SELECT last_insert_rowid()");
    const id = insertId[0].values[0][0];

    this.saveDatabase();
    return id;
  }

  /**
   * 更新排除规则
   */
  async updateExcludeRule(id: number, updates: {
    rule_type?: string;
    pattern?: string;
    description?: string;
    is_regex?: boolean;
    is_enabled?: boolean;
    priority?: number;
  }): Promise<number> {
    await this.ready();

    const setFields: string[] = [];
    const params: any[] = [];

    if (updates.rule_type !== undefined) {
      setFields.push('rule_type = ?');
      params.push(updates.rule_type);
    }
    if (updates.pattern !== undefined) {
      setFields.push('pattern = ?');
      params.push(updates.pattern);
    }
    if (updates.description !== undefined) {
      setFields.push('description = ?');
      params.push(updates.description);
    }
    if (updates.is_regex !== undefined) {
      setFields.push('is_regex = ?');
      params.push(updates.is_regex ? 1 : 0);
    }
    if (updates.is_enabled !== undefined) {
      setFields.push('is_enabled = ?');
      params.push(updates.is_enabled ? 1 : 0);
    }
    if (updates.priority !== undefined) {
      setFields.push('priority = ?');
      params.push(updates.priority);
    }

    if (setFields.length === 0) {
      return 0;
    }

    params.push(id);
    this.db.run(
      `UPDATE index_exclude_rules SET ${setFields.join(', ')} WHERE id = ?`,
      params
    );

    this.saveDatabase();
    return 1;
  }

  /**
   * 删除排除规则
   */
  async deleteExcludeRule(id: number): Promise<number> {
    await this.ready();

    this.db.run('DELETE FROM index_exclude_rules WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== 调试日志操作 ====================

  /**
   * 添加调试日志
   */
  async addDebugLog(component: string, message: string, data?: any): Promise<void> {
    await this.ready();
    
    this.db.run(
      'INSERT INTO debug_logs (component, message, data) VALUES (?, ?, ?)',
      [component, message, data ? JSON.stringify(data) : null]
    );
    this.saveDatabase();
  }

  /**
   * 获取调试日志
   */
  async getDebugLogs(component?: string, limit: number = 100): Promise<any[]> {
    await this.ready();
    
    let sql = 'SELECT * FROM debug_logs';
    const params: any[] = [];

    if (component) {
      sql += ' WHERE component = ?';
      params.push(component);
    }

    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);

    const result = this.db.exec(sql, params);
    return result[0]?.values || [];
  }

  // ==================== 开发环境错误日志操作 ====================

  /**
   * 写入开发环境错误日志
   */
  async addDevErrorLog(log: {
    url: string;
    method: string;
    request_params?: string;
    request_body?: string;
    response_status: number;
    response_body?: string;
    error_message?: string;
  }): Promise<void> {
    await this.ready();

    this.db.run(
      `INSERT INTO dev_error_logs (url, method, request_params, request_body, response_status, response_body, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [log.url, log.method, log.request_params || null, log.request_body || null,
        log.response_status, log.response_body || null, log.error_message || null]
    );
    this.saveDatabase();
  }

  /**
   * 分页查询开发环境错误日志
   */
  async getDevErrorLogs(page: number = 1, pageSize: number = 20): Promise<{
    logs: any[];
    total: number;
    totalPages: number;
    currentPage: number;
  }> {
    await this.ready();

    const offset = (page - 1) * pageSize;

    const rows = this.db.exec(
      `SELECT * FROM dev_error_logs ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [pageSize, offset]
    );

    const logs = rows[0]?.values.map((row: any[]) => ({
      id: row[0],
      url: row[1],
      method: row[2],
      request_params: row[3],
      request_body: row[4],
      response_status: row[5],
      response_body: row[6],
      error_message: row[7],
      created_at: row[8]
    })) || [];

    const countResult = this.db.exec('SELECT COUNT(*) as total FROM dev_error_logs');
    const total = countResult[0]?.values[0][0] || 0;

    return {
      logs,
      total,
      totalPages: Math.ceil(total / pageSize),
      currentPage: page
    };
  }

  /**
   * 清空开发环境错误日志
   */
  async clearDevErrorLogs(): Promise<void> {
    await this.ready();

    this.db.run('DELETE FROM dev_error_logs');
    this.saveDatabase();
  }

  // ==================== 计算器历史操作 ====================

  /**
   * 获取计算器历史
   */
  async getCalculatorHistory(limit: number = 50): Promise<any[]> {
    await this.ready();
    
    const safeLimit = parseInt(String(limit), 10) || 50;
    const result = this.db.exec(
      'SELECT id, expression, result, created_at FROM calculator_history ORDER BY created_at DESC LIMIT ?',
      [safeLimit]
    );
    
    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      expression: row[1],
      result: row[2],
      created_at: row[3]
    })) || [];
  }

  /**
   * 添加计算器历史
   */
  async addCalculatorHistory(expression: string, result: string): Promise<void> {
    await this.ready();
    
    this.db.run(
      'INSERT INTO calculator_history (expression, result) VALUES (?, ?)',
      [expression, result]
    );
    this.saveDatabase();
  }

  /**
   * 删除计算器历史
   */
  async deleteCalculatorHistory(id: number): Promise<number> {
    await this.ready();
    
    this.db.run('DELETE FROM calculator_history WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== 二维码配置操作 ====================

  /**
   * 获取二维码配置
   */
  async getQrcodeConfig(): Promise<any> {
    await this.ready();
    
    const result = this.db.exec('SELECT * FROM qrcode_config WHERE id = 1');
    const row = result[0]?.values[0];
    
    if (!row) return null;
    
    return {
      id: row[0],
      base_url: row[1],
      time_api_url: row[2],
      append_time: Boolean(row[3]),
      qr_size: row[4],
      error_correction_level: row[5],
      updated_at: row[6]
    };
  }

  /**
   * 保存二维码配置
   */
  async saveQrcodeConfig(config: {
    base_url?: string;
    time_api_url?: string;
    append_time?: boolean;
    qr_size?: number;
    error_correction_level?: string;
  }): Promise<void> {
    await this.ready();
    
    const updates: string[] = [];
    const values: any[] = [];

    if (config.base_url !== undefined) {
      updates.push('base_url = ?');
      values.push(config.base_url);
    }
    if (config.time_api_url !== undefined) {
      updates.push('time_api_url = ?');
      values.push(config.time_api_url);
    }
    if (config.append_time !== undefined) {
      updates.push('append_time = ?');
      values.push(config.append_time ? 1 : 0);
    }
    if (config.qr_size !== undefined) {
      updates.push('qr_size = ?');
      values.push(config.qr_size);
    }
    if (config.error_correction_level !== undefined) {
      updates.push('error_correction_level = ?');
      values.push(config.error_correction_level);
    }

    if (updates.length > 0) {
      values.push(1); // id = 1
      this.db.run(
        `UPDATE qrcode_config SET ${updates.join(', ')} WHERE id = ?`,
        values
      );
      this.saveDatabase();
    }
  }

  /**
   * 获取二维码历史
   */
  async getQrcodeHistory(limit: number = 50): Promise<any[]> {
    await this.ready();
    
    const safeLimit = parseInt(String(limit), 10) || 50;
    const result = this.db.exec(
      'SELECT id, base_url, time_api_url, generated_url, append_time, qr_size, error_correction_level, created_at FROM qrcode_history ORDER BY created_at DESC LIMIT ?',
      [safeLimit]
    );
    
    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      base_url: row[1],
      time_api_url: row[2],
      generated_url: row[3],
      append_time: Boolean(row[4]),
      qr_size: row[5],
      error_correction_level: row[6],
      created_at: row[7]
    })) || [];
  }

  /**
   * 添加二维码历史
   */
  async addQrcodeHistory(history: {
    base_url: string;
    time_api_url?: string;
    generated_url: string;
    append_time: boolean;
    qr_size: number;
    error_correction_level: string;
  }): Promise<number> {
    await this.ready();
    
    this.db.run(
      'INSERT INTO qrcode_history (base_url, time_api_url, generated_url, append_time, qr_size, error_correction_level) VALUES (?, ?, ?, ?, ?, ?)',
      [
        history.base_url,
        history.time_api_url || '',
        history.generated_url,
        history.append_time ? 1 : 0,
        history.qr_size,
        history.error_correction_level
      ]
    );
    
    const insertId = this.db.exec("SELECT last_insert_rowid()");
    const id = insertId[0].values[0][0];
    
    this.saveDatabase();
    return id;
  }

  /**
   * 删除二维码历史
   */
  async deleteQrcodeHistory(id: number): Promise<number> {
    await this.ready();
    
    this.db.run('DELETE FROM qrcode_history WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== 倒计时操作 ====================

  /**
   * 获取所有倒计时
   */
  async getCountdowns(): Promise<any[]> {
    await this.ready();
    
    const result = this.db.exec(
      "SELECT id, title, date, time, \"repeat\", created_at, updated_at FROM countdowns ORDER BY created_at DESC"
    );
    
    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      title: row[1],
      date: row[2],
      time: row[3],
      repeat: row[4],
      created_at: row[5],
      updated_at: row[6]
    })) || [];
  }

  /**
   * 添加倒计时
   */
  async addCountdown(countdown: {
    title: string;
    date: string | null;
    time: string | null;
    repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  }): Promise<number> {
    await this.ready();
    
    this.db.run(
      'INSERT INTO countdowns (title, date, time, "repeat") VALUES (?, ?, ?, ?)',
      [countdown.title, countdown.date, countdown.time, countdown.repeat]
    );
    
    const insertId = this.db.exec("SELECT last_insert_rowid()");
    const id = insertId[0].values[0][0];
    
    this.saveDatabase();
    return id;
  }

  /**
   * 更新倒计时
   */
  async updateCountdown(id: number, countdown: {
    title?: string;
    date?: string | null;
    time?: string | null;
    repeat?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  }): Promise<number> {
    await this.ready();
    
    const updates: string[] = [];
    const params: any[] = [];

    if (countdown.title !== undefined) {
      updates.push('title = ?');
      params.push(countdown.title);
    }
    if (countdown.date !== undefined) {
      updates.push('date = ?');
      params.push(countdown.date);
    }
    if (countdown.time !== undefined) {
      updates.push('time = ?');
      params.push(countdown.time);
    }
    if (countdown.repeat !== undefined) {
      updates.push('"repeat" = ?');
      params.push(countdown.repeat);
    }

    if (updates.length === 0) {
      return 0;
    }

    params.push(id);
    this.db.run(
      `UPDATE countdowns SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
    
    this.saveDatabase();
    return 1;
  }

  /**
   * 删除倒计时
   */
  async deleteCountdown(id: number): Promise<number> {
    await this.ready();
    
    this.db.run('DELETE FROM countdowns WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== API文档管理 ====================

  /**
   * 获取所有API文档
   */
  async getApiDocs(): Promise<any[]> {
    await this.ready();

    const result = this.db.exec(
      'SELECT id, name, source_file, created_at, updated_at FROM api_docs ORDER BY updated_at DESC'
    );

    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      name: row[1],
      source_file: row[2],
      created_at: row[3],
      updated_at: row[4]
    })) || [];
  }

  /**
   * 获取单个API文档
   */
  async getApiDocById(id: number): Promise<any | null> {
    await this.ready();

    const result = this.db.exec(
      'SELECT id, name, source_file, openapi_data, created_at, updated_at FROM api_docs WHERE id = ?',
      [id]
    );

    if (!result[0]?.values?.length) {
      return null;
    }

    const row = result[0].values[0];
    return {
      id: row[0],
      name: row[1],
      source_file: row[2],
      openapi_data: row[3],
      created_at: row[4],
      updated_at: row[5]
    };
  }

  /**
   * 添加API文档
   */
  async addApiDoc(doc: {
    name: string;
    source_file?: string;
    openapi_data: string;
  }): Promise<number> {
    await this.ready();
    
    this.db.run(
      'INSERT INTO api_docs (name, source_file, openapi_data) VALUES (?, ?, ?)',
      [doc.name, doc.source_file || '', doc.openapi_data]
    );
    
    const insertId = this.db.exec("SELECT last_insert_rowid()");
    const id = insertId[0].values[0][0];
    
    this.saveDatabase();
    return id;
  }

  /**
   * 更新API文档
   */
  async updateApiDoc(id: number, doc: {
    name?: string;
    source_file?: string;
    openapi_data?: string;
  }): Promise<number> {
    await this.ready();
    
    const updates: string[] = [];
    const params: any[] = [];

    if (doc.name !== undefined) {
      updates.push('name = ?');
      params.push(doc.name);
    }
    if (doc.source_file !== undefined) {
      updates.push('source_file = ?');
      params.push(doc.source_file);
    }
    if (doc.openapi_data !== undefined) {
      updates.push('openapi_data = ?');
      params.push(doc.openapi_data);
    }

    if (updates.length === 0) {
      return 0;
    }

    params.push(id);
    this.db.run(
      `UPDATE api_docs SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
    
    this.saveDatabase();
    return 1;
  }

  /**
   * 删除API文档
   */
  async deleteApiDoc(id: number): Promise<number> {
    await this.ready();
    
    this.db.run('DELETE FROM api_docs WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== Mock路由操作 ====================

  /**
   * 获取模拟路由
   */
  async getMockRoutes(): Promise<any[]> {
    await this.ready();
    
    const result = this.db.exec(
      'SELECT * FROM mock_routes ORDER BY created_at DESC'
    );
    
    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      path: row[1],
      method: row[2],
      response: row[3] ? JSON.parse(row[3]) : null,
      created_at: row[4],
      updated_at: row[5]
    })) || [];
  }

  /**
   * 添加模拟路由
   */
  async addMockRoute(method: string, pathStr: string, response: any): Promise<void> {
    await this.ready();
    
    this.db.run(
      `INSERT OR REPLACE INTO mock_routes (method, path, response, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
      [method, pathStr, JSON.stringify(response)]
    );
    this.saveDatabase();
  }

  /**
   * 删除模拟路由
   */
  async deleteMockRoute(method: string, pathStr: string): Promise<void> {
    await this.ready();
    
    this.db.run('DELETE FROM mock_routes WHERE method = ? AND path = ?', [method, pathStr]);
    this.saveDatabase();
  }

  /**
   * 更新模拟路由
   */
  async updateMockRoute(oldMethod: string, oldPath: string, method: string, pathStr: string, response: any): Promise<void> {
    await this.ready();
    
    this.db.run(
      'UPDATE mockRoutes SET method = ?, path = ?, response = ?, updated_at = CURRENT_TIMESTAMP WHERE method = ? AND path = ?',
      [method, pathStr, JSON.stringify(response), oldMethod, oldPath]
    );
    this.saveDatabase();
  }

  // ==================== 文件打开配置操作 ====================

  /**
   * 获取文件打开配置列表
   */
  async getFileOpenConfigs(): Promise<any[]> {
    await this.ready();
    
    const result = this.db.exec(
      'SELECT * FROM file_open_config ORDER BY extension'
    );
    
    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      extension: row[1],
      open_method: row[2],
      internal_viewer: row[3],
      updated_at: row[4]
    })) || [];
  }

  /**
   * 获取文件打开配置
   */
  async getFileOpenConfig(extension: string): Promise<any | null> {
    await this.ready();
    
    const result = this.db.exec(
      'SELECT * FROM file_open_config WHERE extension = ?',
      [extension]
    );
    const row = result[0]?.values[0];
    
    if (!row) return null;
    
    return {
      id: row[0],
      extension: row[1],
      open_method: row[2],
      internal_viewer: row[3],
      updated_at: row[4]
    };
  }

  /**
   * 保存文件打开配置
   */
  async saveFileOpenConfig(extension: string, openMethod: string, internalViewer?: string): Promise<void> {
    await this.ready();
    
    this.db.run(
      `INSERT OR REPLACE INTO file_open_config (extension, open_method, internal_viewer, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
      [extension, openMethod, internalViewer]
    );
    this.saveDatabase();
  }

  /**
   * 删除文件打开配置
   */
  async deleteFileOpenConfig(extension: string): Promise<void> {
    await this.ready();
    
    this.db.run('DELETE FROM file_open_config WHERE extension = ?', [extension]);
    this.saveDatabase();
  }

  /**
   * 按分类获取文件列表
   * @param category - 文件分类 (image/video/audio/document/code/archive/executable)
   * @param page - 页码
   * @param pageSize - 每页数量
   */
  async getFilesByCategory(
    category: string,
    page: number,
    pageSize: number,
    directoryPaths?: string[],
    directoryKeyword?: string,
    excludeDirectoryPaths?: string[]
  ): Promise<SearchResult> {
    await this.ready();
    
    const offset = (page - 1) * pageSize;
    
    /**
     * 当分类为 all 时，返回所有文件
     */
    if (category === 'all') {
      const dirWhere = this.buildDirectoryWhereClause(directoryPaths);
      const dirKeyword = String(directoryKeyword || '').trim();
      const clauses: string[] = [];
      const whereParams: any[] = [];
      if (dirWhere.clause) {
        clauses.push(dirWhere.clause);
        whereParams.push(...dirWhere.params);
      }
      if (dirKeyword) {
        clauses.push('path LIKE ?');
        whereParams.push(`%${dirKeyword}%`);
      }
      const excludeDirWhere = this.buildDirectoryWhereClause(excludeDirectoryPaths);
      if (excludeDirWhere.clause) {
        clauses.push(`NOT (${excludeDirWhere.clause})`);
        whereParams.push(...excludeDirWhere.params);
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

      const countResult = this.db.exec(
        `SELECT COUNT(*) as total FROM files ${whereSql}`,
        whereParams
      );
      
      const total = countResult[0]?.values[0][0] || 0;
      
      const result = this.db.exec(
        `SELECT id, name, path, extension, size, modified_time, created_time
         FROM files 
         ${whereSql}
         ORDER BY modified_time DESC 
         LIMIT ? OFFSET ?`,
        [...whereParams, pageSize, offset]
      );
      
      const files = result[0] ? result[0].values.map((row: any[]) => ({
        id: row[0],
        name: row[1],
        path: row[2],
        extension: row[3],
        size: row[4],
        modified_time: row[5],
        created_time: row[6]
      })) : [];
      const filesWithThumbnails = await this.attachVideoThumbnails(files);
      
      return { success: true, files: filesWithThumbnails, total, page, pageSize };
    }
    
    const extensions = this.getCategoryExtensions(category);
    
    const placeholders = extensions.map(() => '?').join(',');
    
    const dirWhere = this.buildDirectoryWhereClause(directoryPaths);
    const dirKeyword = String(directoryKeyword || '').trim();
    const whereSegments: string[] = [`extension IN (${placeholders})`];
    const whereParams: any[] = [...extensions];
    if (dirWhere.clause) {
      whereSegments.push(dirWhere.clause);
      whereParams.push(...dirWhere.params);
    }
    if (dirKeyword) {
      whereSegments.push('path LIKE ?');
      whereParams.push(`%${dirKeyword}%`);
    }
    const excludeDirWhere = this.buildDirectoryWhereClause(excludeDirectoryPaths);
    if (excludeDirWhere.clause) {
      whereSegments.push(`NOT (${excludeDirWhere.clause})`);
      whereParams.push(...excludeDirWhere.params);
    }
    const whereClause = whereSegments.join(' AND ');

    const countResult = this.db.exec(
      `SELECT COUNT(*) as total FROM files WHERE ${whereClause}`,
      whereParams
    );
    
    const total = countResult[0]?.values[0][0] || 0;
    
    const result = this.db.exec(
      `SELECT id, name, path, extension, size, modified_time, created_time
       FROM files 
       WHERE ${whereClause}
       ORDER BY modified_time DESC 
       LIMIT ? OFFSET ?`,
      [...whereParams, pageSize, offset]
    );
    
    const files = result[0] ? result[0].values.map((row: any[]) => ({
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      modified_time: row[5],
      created_time: row[6]
    })) : [];
    const filesWithThumbnails = await this.attachVideoThumbnails(files);
    
    return { success: true, files: filesWithThumbnails, total, page, pageSize };
  }

  async getDirectorySuggestions(keyword: string = '', limit: number = 100): Promise<string[]> {
    await this.ready();

    const safeLimit = Math.max(10, Math.min(5000, Number(limit) || 500));
    const result = this.db.exec(
      'SELECT path FROM files ORDER BY modified_time DESC LIMIT ?',
      [safeLimit]
    );

    const set = new Set<string>();
    (result[0]?.values || []).forEach((row: any[]) => {
      const fullPath = String(row[0] || '').trim();
      if (!fullPath) return;
      const dir = path.dirname(fullPath);
      if (dir) set.add(dir);
    });

    const lowerKeyword = String(keyword || '').toLowerCase().trim();
    const list = Array.from(set)
      .filter((item) => (lowerKeyword ? item.toLowerCase().includes(lowerKeyword) : true))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));

    return list.slice(0, Math.max(1, Math.min(200, Number(limit) || 100)));
  }

  async getAppConfigByKey<T = any>(key: string): Promise<T | null> {
    await this.ready();

    const result = this.db.exec(
      'SELECT config_value FROM app_config WHERE config_key = ? LIMIT 1',
      [key]
    );
    const raw = result[0]?.values?.[0]?.[0];
    if (raw === undefined || raw === null || raw === '') {
      return null;
    }

    try {
      return JSON.parse(String(raw)) as T;
    } catch {
      return raw as T;
    }
  }

  async saveAppConfigByKey(key: string, value: any): Promise<void> {
    await this.ready();

    this.db.run(
      `INSERT OR REPLACE INTO app_config (config_key, config_value, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)`,
      [key, JSON.stringify(value ?? null)]
    );
    this.saveDatabase();
  }

  async deleteAppConfigByKey(key: string): Promise<void> {
    await this.ready();
    this.db.run('DELETE FROM app_config WHERE config_key = ?', [key]);
    this.saveDatabase();
  }

  /**
   * 获取各分类的文件数量统计
   * 返回的字段名与前端保持一致（使用单数形式）
   */
  async getFileCounts(): Promise<FileCounts> {
    await this.ready();

    const categories = [
      { key: 'image', exts: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'] },
      { key: 'video', exts: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'] },
      { key: 'audio', exts: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'] },
      { key: 'document', exts: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'] },
      { key: 'code', exts: ['js', 'ts', 'vue', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'html', 'css', 'scss', 'json', 'xml', 'yaml', 'yml'] },
      { key: 'archive', exts: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'] },
      { key: 'executable', exts: ['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage'] }
    ];

    const counts: FileCounts = {
      all: 0,
      image: 0,
      video: 0,
      audio: 0,
      document: 0,
      code: 0,
      archive: 0,
      executable: 0,
      other: 0
    };
    
    // 获取总数
    const allResult = this.db.exec('SELECT COUNT(*) FROM files');
    counts.all = allResult[0]?.values[0][0] || 0;
    
    // 获取各分类数量
    for (const category of categories) {
      const placeholders = category.exts.map(() => '?').join(',');
      const result = this.db.exec(
        `SELECT COUNT(*) FROM files WHERE extension IN (${placeholders})`,
        category.exts
      );
      
      const count = result[0]?.values[0][0] || 0;
      (counts as any)[category.key] = count;
    }
    
    // 计算其他类型
    const knownExts = categories.flatMap(c => c.exts);
    const knownPlaceholders = knownExts.map(() => '?').join(',');
    const otherResult = this.db.exec(
      `SELECT COUNT(*) FROM files WHERE extension NOT IN (${knownPlaceholders})`,
      knownExts
    );
    counts.other = otherResult[0]?.values[0][0] || 0;

    return counts;
  }

  /**
   * 获取分类对应的扩展名列表
   */
  private getCategoryExtensions(category: string): string[] {
    const categoryMap: Record<string, string[]> = {
      image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'],
      video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'],
      audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
      document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'],
      code: ['js', 'ts', 'vue', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'html', 'css', 'scss', 'json', 'xml', 'yaml', 'yml'],
      archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
      executable: ['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage']
    };

    return categoryMap[category] || [];
  }

  /**
   * 清除所有数据（用于强制重新索引）
   * 删除 files 和 file_contents 表中的所有数据
   */
  async clearAllData(): Promise<void> {
    await this.ready();

    try {
      // 删除文件内容索引
      this.db.run('DELETE FROM file_contents');

      // 删除文件索引
      this.db.run('DELETE FROM files');

      // 保存数据库
      this.saveDatabase();
    } catch (error) {
      console.error('[DatabaseService] Failed to clear all data:', error);
      throw error;
    }
  }

  // ==================== 通知消息操作 ====================

  /**
   * 添加通知消息
   */
  async addNotificationMessage(message: {
    category: string;
    level: 'success' | 'warning' | 'error' | 'info';
    title: string;
    summary?: string;
    payload_json?: string;
  }): Promise<number> {
    await this.ready();

    this.db.run(
      `INSERT INTO notification_messages (category, level, title, summary, payload_json)
       VALUES (?, ?, ?, ?, ?)`,
      [
        message.category,
        message.level,
        message.title,
        message.summary || null,
        message.payload_json || null
      ]
    );

    const result = this.db.exec('SELECT last_insert_rowid()');
    const id = result[0]?.values[0][0] || 0;
    this.saveDatabase();
    return id;
  }

  /**
   * 查询通知消息列表
   */
  async getNotificationMessages(options: {
    page?: number;
    pageSize?: number;
    isRead?: boolean;
    category?: string;
  } = {}): Promise<{
    records: any[];
    total: number;
    current: number;
    size: number;
    unreadCount: number;
  }> {
    await this.ready();

    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize || 20));
    const offset = (page - 1) * pageSize;

    let whereClause = '';
    const params: any[] = [];

    if (options.isRead !== undefined) {
      whereClause += 'WHERE is_read = ?';
      params.push(options.isRead ? 1 : 0);
    }

    if (options.category) {
      whereClause += (whereClause ? ' AND' : 'WHERE') + ' category = ?';
      params.push(options.category);
    }

    // 查询总数
    const countResult = this.db.exec(
      `SELECT COUNT(*) as total FROM notification_messages ${whereClause}`,
      params
    );
    const total = countResult[0]?.values[0][0] || 0;

    // 查询未读数
    const unreadResult = this.db.exec(
      'SELECT COUNT(*) FROM notification_messages WHERE is_read = 0'
    );
    const unreadCount = unreadResult[0]?.values[0][0] || 0;

    // 查询列表
    const listResult = this.db.exec(
      `SELECT * FROM notification_messages ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const records = listResult[0]?.values.map((row: any[]) => ({
      id: row[0],
      category: row[1],
      level: row[2],
      title: row[3],
      summary: row[4],
      payload_json: row[5],
      is_read: Boolean(row[6]),
      created_at: row[7],
      updated_at: row[8]
    })) || [];

    return {
      records,
      total,
      current: page,
      size: pageSize,
      unreadCount
    };
  }

  /**
   * 标记通知为已读
   */
  async markNotificationRead(id: number): Promise<void> {
    await this.ready();
    this.db.run(
      'UPDATE notification_messages SET is_read = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [id]
    );
    this.saveDatabase();
  }

  /**
   * 批量标记全部已读
   */
  async markAllNotificationsRead(): Promise<void> {
    await this.ready();
    this.db.run(
      'UPDATE notification_messages SET is_read = 1, updated_at = CURRENT_TIMESTAMP WHERE is_read = 0'
    );
    this.saveDatabase();
  }

  /**
   * 清空已读通知
   */
  async clearReadNotifications(): Promise<number> {
    await this.ready();
    this.db.run('DELETE FROM notification_messages WHERE is_read = 1');
    this.saveDatabase();
    return 1;
  }

  /**
   * 获取未读通知数量
   */
  async getUnreadNotificationCount(): Promise<number> {
    await this.ready();
    const result = this.db.exec('SELECT COUNT(*) FROM notification_messages WHERE is_read = 0');
    return result[0]?.values[0][0] || 0;
  }

  // ==================== 垃圾桶配置操作 ====================

  /**
   * 获取垃圾桶目录配置
   */
  async getRecycleBinConfig(): Promise<{ path: string; updated_at: string | null }> {
    await this.ready();

    const result = this.db.exec('SELECT path, updated_at FROM recycle_bin_config WHERE id = 1 LIMIT 1');
    const row = result[0]?.values?.[0];

    if (!row) {
      return { path: '', updated_at: null };
    }

    return {
      path: String(row[0] || ''),
      updated_at: row[1] ? String(row[1]) : null
    };
  }

  /**
   * 保存垃圾桶目录配置
   */
  async saveRecycleBinConfig(path: string): Promise<void> {
    await this.ready();

    this.db.run(
      `INSERT INTO recycle_bin_config (id, path, updated_at) VALUES (1, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(id) DO UPDATE SET path = excluded.path, updated_at = CURRENT_TIMESTAMP`,
      [path]
    );
    this.saveDatabase();
  }
}
