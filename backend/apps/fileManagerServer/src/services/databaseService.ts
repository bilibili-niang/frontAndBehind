import path from 'path';
import fs from 'fs';
import initSqlJs from 'sql.js';
import { createSqlJsConfig } from '../utils/sqljs';
import {
  buildPaginationMeta,
  ensureDirSync,
  getFileManagerDatabasePath,
  writeFileAtomicSync,
  createMySqlPool,
  query as dbQuery,
  queryOne as dbQueryOne,
  execute as dbExecute
} from '@behind/common';
import { FileResult, SearchResult, FileCounts } from './fileService';
import {
  initializeDatabase as initializeDatabaseSchema,
  migrateExcludeRules
} from './databaseInit';

export class DatabaseService {
  private static sharedDb: any = null;
  private static sharedSQL: any = null;
  private static sharedDbPath = '';
  private static initPromise: Promise<void> | null = null;

  private db: any = null;
  private SQL: any = null;
  private dbPath: string = '';
  private readonly useMySql = true;
  private readonly mysqlPoolName = 'fm-default';

  constructor() {
    this.initializeDatabase();
  }

  /**
   * 初始化 SQLite 数据库连接
   * 使用 sql.js (纯 JavaScript SQLite 实现)
   */
  private async initializeDatabase() {
    if (this.useMySql) {
      const host = process.env.FM_DB_HOST || '127.0.0.1';
      const port = Number(process.env.FM_DB_PORT || 3306);
      const user = process.env.FM_DB_USER || 'root';
      const password = process.env.FM_DB_PASSWORD || '123456';
      const database = process.env.FM_DB_NAME || 'superutils_file_manager';
      createMySqlPool(
        { host, port, user, password, database, waitForConnections: true, connectionLimit: 10, queueLimit: 0 },
        this.mysqlPoolName
      );

      // 创建 MySQL 适配层对象，兼容 SQLite API
      const poolName = this.mysqlPoolName;
      this.db = {
        mysql: true,
        exec: async (sql: string, params?: any[]) => {
          try {
            const rows = await dbQuery<any>(sql, params || [], { poolName });
            if (rows.length === 0) return [];
            return [{
              columns: Object.keys(rows[0]),
              values: rows.map((row: any) => Object.values(row))
            }];
          } catch (e) {
            return [];
          }
        },
        run: async (sql: string, params?: any[]) => {
          if (!params) params = [];
          try {
            await dbExecute(sql, params, { poolName });
            return { changes: 1, lastInsertRowid: 1 };
          } catch (e) {
            return { changes: 0, lastInsertRowid: 0 };
          }
        },
        prepare: (sql: string) => ({
          run: async (params?: any[]) => {
            if (!params) params = [];
            try {
              await dbExecute(sql, params, { poolName });
              return { changes: 1 };
            } catch (e) {
              return { changes: 0 };
            }
          },
          get: async (params?: any[]) => {
            if (!params) params = [];
            try {
              const rows = await dbQuery<any>(sql, params, { poolName });
              return rows.length > 0 ? {
                columns: Object.keys(rows[0]),
                values: Object.values(rows[0]),
                get: (colName: string) => rows[0][colName]
              } : undefined;
            } catch (e) {
              return undefined;
            }
          },
          all: async (params?: any[]) => {
            if (!params) params = [];
            try {
              const rows = await dbQuery<any>(sql, params, { poolName });
              if (rows.length === 0) return [];
              return [{
                columns: Object.keys(rows[0]),
                values: rows.map((row: any) => Object.values(row))
              }];
            } catch (e) {
              return [];
            }
          }
        })
      };

      return;
    }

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
   * 生产环境: Electron 用户数据目录
     */
    this.dbPath = getFileManagerDatabasePath(__dirname);

    // 确保目录存在
    const dbDir = path.dirname(this.dbPath);
    ensureDirSync(dbDir);

    try {
      // 初始化 sql.js
      this.SQL = await initSqlJs(createSqlJsConfig());
      
      // 如果数据库文件已存在,则读取它
      if (fs.existsSync(this.dbPath)) {
        const fileBuffer = fs.readFileSync(this.dbPath);
        this.db = new this.SQL.Database(fileBuffer);
        // 迁移：补全缺失的默认排除规则
        const beforeCountResult = await this.db.exec('SELECT COUNT(*) FROM index_exclude_rules');
        const beforeCount = Number(beforeCountResult?.[0]?.values?.[0]?.[0] || 0);
        const migrateResult = await migrateExcludeRules();
        const afterCountResult = await this.db.exec('SELECT COUNT(*) FROM index_exclude_rules');
        const afterCount = Number(afterCountResult?.[0]?.values?.[0]?.[0] || 0);
        console.log(`[DB Init] exclude_rules before=${beforeCount}, inserted=${migrateResult.inserted}, after=${afterCount}, dbPath=${this.dbPath}`);
        // 无损底层：即使 migrate 内部 rename 持久化失败，也用当前进程的 DB 快照直接覆盖写入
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
   * 保存数据库到文件
   */
  private saveDatabase(): void {
    if (!this.db) return;
    
    try {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      writeFileAtomicSync(this.dbPath, buffer);
    } catch (error) {
      console.error('[DatabaseService] Failed to save database:', error);
    }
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

    const sub = normalized.map(() => 'path LIKE ?').join(' OR ');
    return {
      clause: `(${sub})`,
      params: normalized.map((item) => {
        const clean = item.replace(/[\\/]+$/, '');
        // Windows 盘符根路径：C: -> C:\
        if (/^[a-zA-Z]:$/.test(clean)) {
          return `${clean}%`;
        }
        // 目录路径统一追加分隔符后做前缀匹配
        if (clean.includes('\\')) {
          return `${clean}\\%`;
        }
        if (clean.includes('/')) {
          return `${clean}/%`;
        }
        // 底层：未知格式按 Windows 风格处理
        return `${clean}\\%`;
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
      minSize?: number;
      maxSize?: number;
      directoryPaths?: string[];
      directoryKeyword?: string;
    } = {}
  ): Promise<SearchResult> {
    await this.ready();

    if (this.useMySql) {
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

      const rows = await dbQuery<any>(
        `SELECT * FROM files ${whereClause} ORDER BY modified_time DESC LIMIT ? OFFSET ?`,
        [...params, pageSize, offset],
        { poolName: this.mysqlPoolName }
      );
      const countRow = await dbQueryOne<{ total: number }>(
        `SELECT COUNT(*) as total FROM files ${whereClause}`,
        params,
        { poolName: this.mysqlPoolName }
      );
      const total = Number(countRow?.total || 0);
      const files = rows.map((row: any) => ({
        id: Number(row.id),
        name: String(row.name),
        path: String(row.path),
        extension: String(row.extension),
        size: Number(row.size),
        created_time: String(row.created_time),
        modified_time: String(row.modified_time),
        accessed_time: String(row.accessed_time),
        hash: String(row.hash || ''),
        is_hidden: Boolean(row.is_hidden),
        is_readonly: Boolean(row.is_readonly),
        is_system: Boolean(row.is_system),
        attributes: String(row.attributes || '')
      }));
      return { files, ...buildPaginationMeta(total, page, pageSize) };
    }
    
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

    // 查询数据
    const rows = await this.db.exec(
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

    // 获取总数
    const countResult = await this.db.exec(
      `SELECT COUNT(*) as total FROM files ${whereClause}`,
      params
    );
    const total = countResult[0]?.values[0][0] || 0;

    return { files, ...buildPaginationMeta(total, page, pageSize) };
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

    if (this.useMySql) {
      const result = await dbExecute(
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
        ],
        { poolName: this.mysqlPoolName }
      );
      return Number(result.insertId || 0);
    }

    await this.db.run(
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
    const result = await this.db.exec('SELECT last_insert_rowid()');
    const fileId = result[0]?.values[0][0];

    this.saveDatabase();
    return fileId;
  }

  /**
   * 更新文件信息（用于增量索引）
   * @param id - 文件 ID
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

    await this.db.run(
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

    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT id, path, name, modified_time FROM files',
        [],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => ({
        id: Number(row.id),
        path: String(row.path),
        name: String(row.name),
        modified_time: String(row.modified_time)
      }));
    }

    const result = await this.db.exec(
      'SELECT id, path, name, modified_time FROM files'
    );

    return result[0]?.values.map((row: any[]) => ({
      id: row[0],
      path: row[1],
      name: row[2],
      modified_time: row[3]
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

    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT rule_type, pattern, is_regex FROM index_exclude_rules WHERE is_enabled = 1',
        [],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => ({
        rule_type: String(row.rule_type),
        pattern: String(row.pattern),
        is_regex: Boolean(row.is_regex)
      }));
    }

    const result = await this.db.exec(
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

    if (this.useMySql) {
      const row = await dbQueryOne<{ total: number }>(
        'SELECT COUNT(*) as total FROM file_contents WHERE file_id = ?',
        [fileId],
        { poolName: this.mysqlPoolName }
      );
      return Number(row?.total || 0) > 0;
    }

    const result = await this.db.exec(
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

    if (this.useMySql) {
      await dbExecute(
        `INSERT INTO file_contents (file_id, content, content_preview, indexed_at)
         VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
         content = VALUES(content),
         content_preview = VALUES(content_preview),
         indexed_at = CURRENT_TIMESTAMP`,
        [fileId, content, preview],
        { poolName: this.mysqlPoolName }
      );
      return;
    }

    await this.db.run(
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

    if (this.useMySql) {
      const rows = await dbQuery<any>(
        `SELECT f.id, f.name, f.path, f.extension, f.size, f.modified_time,
                fc.content_preview,
                (LENGTH(fc.content) - LENGTH(REPLACE(LOWER(fc.content), LOWER(?), ''))) / NULLIF(LENGTH(?), 0) as match_count
         FROM files f
         JOIN file_contents fc ON f.id = fc.file_id
         WHERE LOWER(fc.content) LIKE LOWER(?)
         ORDER BY match_count DESC, f.modified_time DESC
         LIMIT ? OFFSET ?`,
        [keyword, keyword, `%${keyword}%`, pageSize, offset],
        { poolName: this.mysqlPoolName }
      );
      const countRow = await dbQueryOne<any>(
        `SELECT COUNT(*) as total FROM file_contents fc
         JOIN files f ON f.id = fc.file_id
         WHERE LOWER(fc.content) LIKE LOWER(?)`,
        [`%${keyword}%`],
        { poolName: this.mysqlPoolName }
      );
      const total = Number(countRow?.total || 0);
      const paging = buildPaginationMeta(total, page, pageSize);
      return {
        results: rows.map((row: any) => ({
          id: Number(row.id),
          name: String(row.name),
          path: String(row.path),
          extension: String(row.extension),
          size: Number(row.size),
          modified_time: String(row.modified_time),
          contentPreview: String(row.content_preview || ''),
          matchCount: Number(row.match_count || 0)
        })),
        totalPages: paging.totalPages,
        currentPage: paging.currentPage
      };
    }

    // 搜索匹配的文件
    const searchResult = await this.db.exec(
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
    const countResult = await this.db.exec(
      `SELECT COUNT(*) FROM file_contents fc
       JOIN files f ON f.id = fc.file_id
       WHERE LOWER(fc.content) LIKE LOWER(?)`,
      [`%${keyword}%`]
    );

    const total = countResult[0]?.values[0][0] || 0;
    const paging = buildPaginationMeta(total, page, pageSize);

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
      results,
      totalPages: paging.totalPages,
      currentPage: paging.currentPage
    };
  }




  /**
   * 删除文件
   */
  async deleteFile(id: number): Promise<boolean> {
    await this.ready();

    if (this.useMySql) {
      const result = await dbExecute('DELETE FROM files WHERE id = ?', [id], {
        poolName: this.mysqlPoolName
      });
      return Number(result.affectedRows || 0) > 0;
    }
    
    await this.db.run('DELETE FROM files WHERE id = ?', [id]);
    this.saveDatabase();
    return true; // sql.js 不返回影响行数
  }

  // ==================== 搜索历史操作 ====================

  /**
   * 保存搜索历史
   */
  async saveSearchHistory(query: string, searchType: string, resultCount: number): Promise<void> {
    await this.ready();

    if (this.useMySql) {
      await dbExecute(
        'INSERT INTO search_history (query, search_type, result_count) VALUES (?, ?, ?)',
        [query, searchType, resultCount],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    
    await this.db.run(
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

    if (this.useMySql) {
      const rows = await dbQuery<any>(sql, params, { poolName: this.mysqlPoolName });
      return rows.map((row: any) => ({
        id: Number(row.id),
        query: String(row.query),
        search_type: String(row.search_type),
        result_count: Number(row.result_count || 0),
        created_at: String(row.created_at)
      }));
    }

    const result = await this.db.exec(sql, params);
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

    if (this.useMySql) {
      const result = await dbExecute('DELETE FROM search_history WHERE id = ?', [id], {
        poolName: this.mysqlPoolName
      });
      return Number(result.affectedRows || 0);
    }
    
    await this.db.run('DELETE FROM search_history WHERE id = ?', [id]);
    this.saveDatabase();
    return 1; // sql.js 假定成功删除
  }

  /**
   * 清除所有搜索历史
   */
  async clearSearchHistory(): Promise<void> {
    await this.ready();

    if (this.useMySql) {
      await dbExecute('DELETE FROM search_history', [], { poolName: this.mysqlPoolName });
      return;
    }

    await this.db.run('DELETE FROM search_history');
    this.saveDatabase();
  }

  // ==================== 排除规则操作 ====================

  /**
   * 获取所有排除规则
   */
  async getExcludeRules(): Promise<any[]> {
    await this.ready();

    const result = await this.db.exec(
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

    await this.db.run(
      'INSERT INTO index_exclude_rules (rule_type, pattern, description, is_regex, priority) VALUES (?, ?, ?, ?, ?)',
      [rule.rule_type, rule.pattern, rule.description || '', rule.is_regex ? 1 : 0, rule.priority || 0]
    );

    const insertId = await this.db.exec("SELECT last_insert_rowid()");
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
    await this.db.run(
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

    await this.db.run('DELETE FROM index_exclude_rules WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== 调试日志操作 ====================

  /**
   * 添加调试日志
   */
  async addDebugLog(component: string, message: string, data?: any): Promise<void> {
    await this.ready();

    if (this.useMySql) {
      await dbExecute(
        'INSERT INTO debug_logs (component, message, data) VALUES (?, ?, ?)',
        [component, message, data ? JSON.stringify(data) : null],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    
    await this.db.run(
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

    if (this.useMySql) {
      const rows = await dbQuery<any>(sql, params, { poolName: this.mysqlPoolName });
      return rows;
    }

    const result = await this.db.exec(sql, params);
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

    if (this.useMySql) {
      await dbExecute(
        `INSERT INTO dev_error_logs (url, method, request_params, request_body, response_status, response_body, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          log.url,
          log.method,
          log.request_params || null,
          log.request_body || null,
          log.response_status,
          log.response_body || null,
          log.error_message || null
        ],
        { poolName: this.mysqlPoolName }
      );
      return;
    }

    await this.db.run(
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
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        `SELECT * FROM dev_error_logs ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [pageSize, offset],
        { poolName: this.mysqlPoolName }
      );
      const countRow = await dbQueryOne<any>(
        'SELECT COUNT(*) as total FROM dev_error_logs',
        [],
        { poolName: this.mysqlPoolName }
      );
      const total = Number(countRow?.total || 0);
      const paging = buildPaginationMeta(total, page, pageSize);
      const logs = rows.map((row: any) => ({
        id: Number(row.id),
        url: String(row.url || ''),
        method: String(row.method || ''),
        request_params: row.request_params,
        request_body: row.request_body,
        response_status: Number(row.response_status || 0),
        response_body: row.response_body,
        error_message: row.error_message,
        created_at: String(row.created_at || '')
      }));
      return { logs, total, totalPages: paging.totalPages, currentPage: paging.currentPage };
    }

    const rows = await this.db.exec(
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

    const countResult = await this.db.exec('SELECT COUNT(*) as total FROM dev_error_logs');
    const total = countResult[0]?.values[0][0] || 0;

    const paging = buildPaginationMeta(total, page, pageSize);
    return { logs, total, totalPages: paging.totalPages, currentPage: paging.currentPage };
  }

  async getSearchSuggestions(keyword: string, limit: number = 10): Promise<string[]> {
    await this.ready();
    const kw = String(keyword || '').trim();
    if (!kw) return [];
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 10));
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT query FROM search_history WHERE query LIKE ? ORDER BY updated_at DESC LIMIT ?',
        [`%${kw}%`, safeLimit],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => String(row.query || ''));
    }
    const result = await this.db.exec(
      'SELECT query FROM search_history WHERE query LIKE ? ORDER BY updated_at DESC LIMIT ?',
      [`%${kw}%`, safeLimit]
    );
    return (result[0]?.values || []).map((row: any[]) => String(row[0] || ''));
  }

  async addSearchHistory(query: string, searchType: string, resultCount: number): Promise<void> {
    await this.saveSearchHistory(query, searchType, resultCount);
  }

  async clearDebugLogs(): Promise<void> {
    await this.ready();
    if (this.useMySql) {
      await dbExecute('DELETE FROM debug_logs', [], { poolName: this.mysqlPoolName });
      return;
    }
    await this.db.run('DELETE FROM debug_logs');
    this.saveDatabase();
  }

  async getWindowState(): Promise<any | null> {
    await this.ready();
    if (this.useMySql) {
      const row = await dbQueryOne<any>(
        'SELECT * FROM window_state WHERE id = 1 LIMIT 1',
        [],
        { poolName: this.mysqlPoolName }
      );
      if (!row) return null;
      return {
        id: Number(row.id),
        width: Number(row.width),
        height: Number(row.height),
        x: Number(row.x),
        y: Number(row.y),
        is_maximized: Boolean(row.is_maximized),
        is_fullscreen: Boolean(row.is_fullscreen),
        updated_at: String(row.updated_at)
      };
    }
    const result = await this.db.exec('SELECT * FROM window_state WHERE id = 1 LIMIT 1');
    const row = result[0]?.values?.[0];
    if (!row) return null;
    return {
      id: row[0],
      width: row[1],
      height: row[2],
      x: row[3],
      y: row[4],
      is_maximized: Boolean(row[5]),
      is_fullscreen: Boolean(row[6]),
      updated_at: row[7]
    };
  }

  async saveWindowState(payload: {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
    is_maximized?: boolean;
    is_fullscreen?: boolean;
  }): Promise<void> {
    await this.ready();

    if (this.useMySql) {
      await dbExecute(
        `INSERT INTO window_state (id, width, height, x, y, is_maximized, is_fullscreen, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
         width = VALUES(width),
         height = VALUES(height),
         x = VALUES(x),
         y = VALUES(y),
         is_maximized = VALUES(is_maximized),
         is_fullscreen = VALUES(is_fullscreen),
         updated_at = CURRENT_TIMESTAMP`,
        [
          payload.width ?? 1200,
          payload.height ?? 800,
          payload.x ?? 0,
          payload.y ?? 0,
          payload.is_maximized ? 1 : 0,
          payload.is_fullscreen ? 1 : 0
        ],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    await this.db.run(
      `INSERT OR REPLACE INTO window_state (id, width, height, x, y, is_maximized, is_fullscreen, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        payload.width ?? 1200,
        payload.height ?? 800,
        payload.x ?? 0,
        payload.y ?? 0,
        payload.is_maximized ? 1 : 0,
        payload.is_fullscreen ? 1 : 0
      ]
    );
    this.saveDatabase();
  }

  async clearCalculatorHistory(): Promise<void> {
    await this.ready();
    if (this.useMySql) {
      await dbExecute('DELETE FROM calculator_history', [], { poolName: this.mysqlPoolName });
      return;
    }
    await this.db.run('DELETE FROM calculator_history');
    this.saveDatabase();
  }

  async clearQrcodeHistory(): Promise<void> {
    await this.ready();
    if (this.useMySql) {
      await dbExecute('DELETE FROM qrcode_history', [], { poolName: this.mysqlPoolName });
      return;
    }
    await this.db.run('DELETE FROM qrcode_history');
    this.saveDatabase();
  }

  async getContentIndexStats(): Promise<{
    totalFiles: number;
    indexedFiles: number;
    lastIndexed: string | null;
  }> {
    await this.ready();
    if (this.useMySql) {
      const totalFilesRow = await dbQueryOne<any>('SELECT COUNT(*) as total FROM files', [], { poolName: this.mysqlPoolName });
      const indexedFilesRow = await dbQueryOne<any>('SELECT COUNT(*) as total FROM file_contents', [], { poolName: this.mysqlPoolName });
      const lastIndexedRow = await dbQueryOne<any>('SELECT MAX(indexed_at) as lastIndexed FROM file_contents', [], { poolName: this.mysqlPoolName });
      return {
        totalFiles: Number(totalFilesRow?.total || 0),
        indexedFiles: Number(indexedFilesRow?.total || 0),
        lastIndexed: (lastIndexedRow?.lastIndexed ?? null) as string | null
      };
    }
    const totalFilesResult = await this.db.exec('SELECT COUNT(*) FROM files');
    const indexedFilesResult = await this.db.exec('SELECT COUNT(*) FROM file_contents');
    const lastIndexedResult = await this.db.exec('SELECT MAX(indexed_at) FROM file_contents');
    return {
      totalFiles: Number(totalFilesResult?.[0]?.values?.[0]?.[0] || 0),
      indexedFiles: Number(indexedFilesResult?.[0]?.values?.[0]?.[0] || 0),
      lastIndexed: (lastIndexedResult?.[0]?.values?.[0]?.[0] ?? null) as string | null
    };
  }

  /**
   * 清空开发环境错误日志
   */
  async clearDevErrorLogs(): Promise<void> {
    await this.ready();
    if (this.useMySql) {
      await dbExecute('DELETE FROM dev_error_logs', [], { poolName: this.mysqlPoolName });
      return;
    }

    await this.db.run('DELETE FROM dev_error_logs');
    this.saveDatabase();
  }

  // ==================== 计算器历史操作====================

  /**
   * 获取计算器历史
   */
  async getCalculatorHistory(limit: number = 50): Promise<any[]> {
    await this.ready();
    
    const safeLimit = parseInt(String(limit), 10) || 50;
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT id, expression, result, created_at FROM calculator_history ORDER BY created_at DESC LIMIT ?',
        [safeLimit],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => ({
        id: Number(row.id),
        expression: String(row.expression),
        result: String(row.result),
        created_at: String(row.created_at)
      }));
    }
    const result = await this.db.exec(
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
    if (this.useMySql) {
      await dbExecute(
        'INSERT INTO calculator_history (expression, result) VALUES (?, ?)',
        [expression, result],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    
    await this.db.run(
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
    if (this.useMySql) {
      const r = await dbExecute('DELETE FROM calculator_history WHERE id = ?', [id], { poolName: this.mysqlPoolName });
      return Number(r.affectedRows || 0);
    }
    
    await this.db.run('DELETE FROM calculator_history WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== 二维码配置操作 ====================

  /**
   * 获取二维码配置
   */
  async getQrcodeConfig(): Promise<any> {
    await this.ready();
    if (this.useMySql) {
      const row = await dbQueryOne<any>('SELECT * FROM qrcode_config WHERE id = 1', [], { poolName: this.mysqlPoolName });
      if (!row) return null;
      return {
        id: Number(row.id),
        base_url: String(row.base_url || ''),
        time_api_url: String(row.time_api_url || ''),
        append_time: Boolean(row.append_time),
        qr_size: Number(row.qr_size || 0),
        error_correction_level: String(row.error_correction_level || ''),
        updated_at: String(row.updated_at || '')
      };
    }
    
    const result = await this.db.exec('SELECT * FROM qrcode_config WHERE id = 1');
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
    if (this.useMySql) {
      const updates: string[] = [];
      const values: any[] = [];
      if (config.base_url !== undefined) { updates.push('base_url = ?'); values.push(config.base_url); }
      if (config.time_api_url !== undefined) { updates.push('time_api_url = ?'); values.push(config.time_api_url); }
      if (config.append_time !== undefined) { updates.push('append_time = ?'); values.push(config.append_time ? 1 : 0); }
      if (config.qr_size !== undefined) { updates.push('qr_size = ?'); values.push(config.qr_size); }
      if (config.error_correction_level !== undefined) { updates.push('error_correction_level = ?'); values.push(config.error_correction_level); }
      if (updates.length > 0) {
        values.push(1);
        await dbExecute(`UPDATE qrcode_config SET ${updates.join(', ')} WHERE id = ?`, values, { poolName: this.mysqlPoolName });
      }
      return;
    }
    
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
      await this.db.run(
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
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT id, base_url, time_api_url, generated_url, append_time, qr_size, error_correction_level, created_at FROM qrcode_history ORDER BY created_at DESC LIMIT ?',
        [safeLimit],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => ({
        id: Number(row.id),
        base_url: String(row.base_url || ''),
        time_api_url: String(row.time_api_url || ''),
        generated_url: String(row.generated_url || ''),
        append_time: Boolean(row.append_time),
        qr_size: Number(row.qr_size || 0),
        error_correction_level: String(row.error_correction_level || ''),
        created_at: String(row.created_at || '')
      }));
    }
    const result = await this.db.exec(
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
    if (this.useMySql) {
      const r = await dbExecute(
        'INSERT INTO qrcode_history (base_url, time_api_url, generated_url, append_time, qr_size, error_correction_level) VALUES (?, ?, ?, ?, ?, ?)',
        [history.base_url, history.time_api_url || '', history.generated_url, history.append_time ? 1 : 0, history.qr_size, history.error_correction_level],
        { poolName: this.mysqlPoolName }
      );
      return Number(r.insertId || 0);
    }
    
    await this.db.run(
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
    
    const insertId = await this.db.exec("SELECT last_insert_rowid()");
    const id = insertId[0].values[0][0];
    
    this.saveDatabase();
    return id;
  }

  /**
   * 删除二维码历史
   */
  async deleteQrcodeHistory(id: number): Promise<number> {
    await this.ready();
    if (this.useMySql) {
      const r = await dbExecute('DELETE FROM qrcode_history WHERE id = ?', [id], { poolName: this.mysqlPoolName });
      return Number(r.affectedRows || 0);
    }
    
    await this.db.run('DELETE FROM qrcode_history WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== 倒计时操作 ====================

  /**
   * 获取所有倒计时
   */
  async getCountdowns(): Promise<any[]> {
    await this.ready();
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT id, title, date, time, `repeat`, created_at, updated_at FROM countdowns ORDER BY created_at DESC',
        [],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => ({
        id: Number(row.id), title: String(row.title || ''), date: row.date, time: row.time, repeat: row.repeat, created_at: String(row.created_at || ''), updated_at: String(row.updated_at || '')
      }));
    }
    
    const result = await this.db.exec(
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
    if (this.useMySql) {
      const r = await dbExecute(
        'INSERT INTO countdowns (title, date, time, `repeat`) VALUES (?, ?, ?, ?)',
        [countdown.title, countdown.date, countdown.time, countdown.repeat],
        { poolName: this.mysqlPoolName }
      );
      return Number(r.insertId || 0);
    }
    
    await this.db.run(
      'INSERT INTO countdowns (title, date, time, "repeat") VALUES (?, ?, ?, ?)',
      [countdown.title, countdown.date, countdown.time, countdown.repeat]
    );
    
    const insertId = await this.db.exec("SELECT last_insert_rowid()");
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
    if (this.useMySql) {
      const updates: string[] = [];
      const params: any[] = [];
      if (countdown.title !== undefined) { updates.push('title = ?'); params.push(countdown.title); }
      if (countdown.date !== undefined) { updates.push('date = ?'); params.push(countdown.date); }
      if (countdown.time !== undefined) { updates.push('time = ?'); params.push(countdown.time); }
      if (countdown.repeat !== undefined) { updates.push('`repeat` = ?'); params.push(countdown.repeat); }
      if (updates.length === 0) return 0;
      params.push(id);
      const r = await dbExecute(`UPDATE countdowns SET ${updates.join(', ')} WHERE id = ?`, params, { poolName: this.mysqlPoolName });
      return Number(r.affectedRows || 0);
    }
    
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
    await this.db.run(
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
    if (this.useMySql) {
      const r = await dbExecute('DELETE FROM countdowns WHERE id = ?', [id], { poolName: this.mysqlPoolName });
      return Number(r.affectedRows || 0);
    }
    
    await this.db.run('DELETE FROM countdowns WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== API 文档管理 ====================

  /**
   * 获取所有 API 文档
   */
  async getApiDocs(): Promise<any[]> {
    await this.ready();
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT id, name, source_file, created_at, updated_at FROM api_docs ORDER BY updated_at DESC',
        [],
        { poolName: this.mysqlPoolName }
      );
      return rows.map((row: any) => ({ id: Number(row.id), name: String(row.name), source_file: String(row.source_file || ''), created_at: String(row.created_at || ''), updated_at: String(row.updated_at || '') }));
    }

    const result = await this.db.exec(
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
   * 获取单个 API 文档
   */
  async getApiDocById(id: number): Promise<any | null> {
    await this.ready();
    if (this.useMySql) {
      const row = await dbQueryOne<any>(
        'SELECT id, name, source_file, openapi_data, created_at, updated_at FROM api_docs WHERE id = ?',
        [id],
        { poolName: this.mysqlPoolName }
      );
      if (!row) return null;
      return {
        id: Number(row.id), name: String(row.name), source_file: String(row.source_file || ''), openapi_data: row.openapi_data, created_at: String(row.created_at || ''), updated_at: String(row.updated_at || '')
      };
    }

    const result = await this.db.exec(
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
   * 添加 API 文档
   */
  async addApiDoc(doc: {
    name: string;
    source_file?: string;
    openapi_data: string;
  }): Promise<number> {
    await this.ready();
    if (this.useMySql) {
      const r = await dbExecute(
        'INSERT INTO api_docs (name, source_file, openapi_data) VALUES (?, ?, ?)',
        [doc.name, doc.source_file || '', doc.openapi_data],
        { poolName: this.mysqlPoolName }
      );
      return Number(r.insertId || 0);
    }
    
    await this.db.run(
      'INSERT INTO api_docs (name, source_file, openapi_data) VALUES (?, ?, ?)',
      [doc.name, doc.source_file || '', doc.openapi_data]
    );
    
    const insertId = await this.db.exec("SELECT last_insert_rowid()");
    const id = insertId[0].values[0][0];
    
    this.saveDatabase();
    return id;
  }

  /**
   * 更新 API 文档
   */
  async updateApiDoc(id: number, doc: {
    name?: string;
    source_file?: string;
    openapi_data?: string;
  }): Promise<number> {
    await this.ready();
    if (this.useMySql) {
      const updates: string[] = [];
      const params: any[] = [];
      if (doc.name !== undefined) { updates.push('name = ?'); params.push(doc.name); }
      if (doc.source_file !== undefined) { updates.push('source_file = ?'); params.push(doc.source_file); }
      if (doc.openapi_data !== undefined) { updates.push('openapi_data = ?'); params.push(doc.openapi_data); }
      if (updates.length === 0) return 0;
      params.push(id);
      const r = await dbExecute(`UPDATE api_docs SET ${updates.join(', ')} WHERE id = ?`, params, { poolName: this.mysqlPoolName });
      return Number(r.affectedRows || 0);
    }
    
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
    await this.db.run(
      `UPDATE api_docs SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
    
    this.saveDatabase();
    return 1;
  }

  /**
   * 删除 API 文档
   */
  async deleteApiDoc(id: number): Promise<number> {
    await this.ready();
    if (this.useMySql) {
      const r = await dbExecute('DELETE FROM api_docs WHERE id = ?', [id], { poolName: this.mysqlPoolName });
      return Number(r.affectedRows || 0);
    }
    
    await this.db.run('DELETE FROM api_docs WHERE id = ?', [id]);
    this.saveDatabase();
    return 1;
  }

  // ==================== Mock 路由操作 ====================

  /**
   * 获取模拟路由
   */
  async getMockRoutes(): Promise<any[]> {
    await this.ready();
    if (this.useMySql) {
      const rows = await dbQuery<any>('SELECT * FROM mock_routes ORDER BY created_at DESC', [], { poolName: this.mysqlPoolName });
      return rows.map((row: any) => ({
        id: Number(row.id), path: String(row.path), method: String(row.method), response: row.response ? JSON.parse(String(row.response)) : null, created_at: String(row.created_at || ''), updated_at: String(row.updated_at || '')
      }));
    }
    
    const result = await this.db.exec(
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
    if (this.useMySql) {
      await dbExecute(
        `INSERT INTO mock_routes (method, path, response, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE response = VALUES(response), updated_at = CURRENT_TIMESTAMP`,
        [method, pathStr, JSON.stringify(response)],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    
    await this.db.run(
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
    if (this.useMySql) {
      await dbExecute('DELETE FROM mock_routes WHERE method = ? AND path = ?', [method, pathStr], { poolName: this.mysqlPoolName });
      return;
    }
    
    await this.db.run('DELETE FROM mock_routes WHERE method = ? AND path = ?', [method, pathStr]);
    this.saveDatabase();
  }

  /**
   * 更新模拟路由
   */
  async updateMockRoute(oldMethod: string, oldPath: string, method: string, pathStr: string, response: any): Promise<void> {
    await this.ready();
    if (this.useMySql) {
      await dbExecute(
        'UPDATE mock_routes SET method = ?, path = ?, response = ?, updated_at = CURRENT_TIMESTAMP WHERE method = ? AND path = ?',
        [method, pathStr, JSON.stringify(response), oldMethod, oldPath],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    
    await this.db.run(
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
    if (this.useMySql) {
      const rows = await dbQuery<any>('SELECT * FROM file_open_config ORDER BY extension', [], { poolName: this.mysqlPoolName });
      return rows.map((row: any) => ({
        id: Number(row.id), extension: String(row.extension), open_method: String(row.open_method), internal_viewer: row.internal_viewer, updated_at: String(row.updated_at || '')
      }));
    }
    
    const result = await this.db.exec(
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
    if (this.useMySql) {
      const row = await dbQueryOne<any>('SELECT * FROM file_open_config WHERE extension = ?', [extension], { poolName: this.mysqlPoolName });
      if (!row) return null;
      return {
        id: Number(row.id), extension: String(row.extension), open_method: String(row.open_method), internal_viewer: row.internal_viewer, updated_at: String(row.updated_at || '')
      };
    }
    
    const result = await this.db.exec(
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
    if (this.useMySql) {
      await dbExecute(
        `INSERT INTO file_open_config (extension, open_method, internal_viewer, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE open_method = VALUES(open_method), internal_viewer = VALUES(internal_viewer), updated_at = CURRENT_TIMESTAMP`,
        [extension, openMethod, internalViewer],
        { poolName: this.mysqlPoolName }
      );
      return;
    }
    
    await this.db.run(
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
    if (this.useMySql) {
      await dbExecute('DELETE FROM file_open_config WHERE extension = ?', [extension], { poolName: this.mysqlPoolName });
      return;
    }
    
    await this.db.run('DELETE FROM file_open_config WHERE extension = ?', [extension]);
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
    directoryKeyword?: string
  ): Promise<SearchResult> {
    await this.ready();
    
    const offset = (page - 1) * pageSize;
    if (this.useMySql) {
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
        const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
        const countRow = await dbQueryOne<any>(
          `SELECT COUNT(*) as total FROM files ${whereSql}`,
          whereParams,
          { poolName: this.mysqlPoolName }
        );
        const total = Number(countRow?.total || 0);
        const rows = await dbQuery<any>(
          `SELECT id, name, path, extension, size, created_time, modified_time, accessed_time, hash, is_hidden, is_readonly, is_system, attributes
           FROM files
           ${whereSql}
           ORDER BY modified_time DESC
           LIMIT ? OFFSET ?`,
          [...whereParams, pageSize, offset],
          { poolName: this.mysqlPoolName }
        );
        const files = rows.map((row: any) => ({
          id: Number(row.id),
          name: String(row.name),
          path: String(row.path),
          extension: String(row.extension),
          size: Number(row.size),
          created_time: String(row.created_time),
          modified_time: String(row.modified_time),
          accessed_time: String(row.accessed_time || ''),
          hash: String(row.hash || ''),
          is_hidden: Boolean(row.is_hidden),
          is_readonly: Boolean(row.is_readonly),
          is_system: Boolean(row.is_system),
          attributes: String(row.attributes || '')
        }));
        return { files, ...buildPaginationMeta(total, page, pageSize) };
      }

      const extensions = this.getCategoryExtensions(category);
      if (extensions.length === 0) {
        return { files: [], ...buildPaginationMeta(0, page, pageSize) };
      }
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
      const whereClause = whereSegments.join(' AND ');
      const countRow = await dbQueryOne<any>(
        `SELECT COUNT(*) as total FROM files WHERE ${whereClause}`,
        whereParams,
        { poolName: this.mysqlPoolName }
      );
      const total = Number(countRow?.total || 0);
      const rows = await dbQuery<any>(
        `SELECT id, name, path, extension, size, created_time, modified_time, accessed_time, hash, is_hidden, is_readonly, is_system, attributes
         FROM files
         WHERE ${whereClause}
         ORDER BY modified_time DESC
         LIMIT ? OFFSET ?`,
        [...whereParams, pageSize, offset],
        { poolName: this.mysqlPoolName }
      );
      const files = rows.map((row: any) => ({
        id: Number(row.id),
        name: String(row.name),
        path: String(row.path),
        extension: String(row.extension),
        size: Number(row.size),
        created_time: String(row.created_time),
        modified_time: String(row.modified_time),
        accessed_time: String(row.accessed_time || ''),
        hash: String(row.hash || ''),
        is_hidden: Boolean(row.is_hidden),
        is_readonly: Boolean(row.is_readonly),
        is_system: Boolean(row.is_system),
        attributes: String(row.attributes || '')
      }));
      return { files, ...buildPaginationMeta(total, page, pageSize) };
    }
    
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
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

      const countResult = await this.db.exec(
        `SELECT COUNT(*) as total FROM files ${whereSql}`,
        whereParams
      );
      
      const total = countResult[0]?.values[0][0] || 0;
      
      const result = await this.db.exec(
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
      
      return { files, ...buildPaginationMeta(total, page, pageSize) };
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
    const whereClause = whereSegments.join(' AND ');

    const countResult = await this.db.exec(
      `SELECT COUNT(*) as total FROM files WHERE ${whereClause}`,
      whereParams
    );
    
    const total = countResult[0]?.values[0][0] || 0;
    
    const result = await this.db.exec(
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
    
    return { files, ...buildPaginationMeta(total, page, pageSize) };
  }

  async getDirectorySuggestions(keyword: string = '', limit: number = 100): Promise<string[]> {
    await this.ready();

    const safeLimit = Math.max(10, Math.min(5000, Number(limit) || 500));
    if (this.useMySql) {
      const rows = await dbQuery<any>(
        'SELECT path FROM files ORDER BY modified_time DESC LIMIT ?',
        [safeLimit],
        { poolName: this.mysqlPoolName }
      );
      const set = new Set<string>();
      rows.forEach((row: any) => {
        const fullPath = String(row.path || '').trim();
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
    const result = await this.db.exec(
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
    if (this.useMySql) {
      const row = await dbQueryOne<any>(
        'SELECT config_value FROM app_config WHERE config_key = ? LIMIT 1',
        [key],
        { poolName: this.mysqlPoolName }
      );
      const raw = row?.config_value;
      if (raw === undefined || raw === null || raw === '') {
        return null;
      }
      try {
        return JSON.parse(String(raw)) as T;
      } catch {
        return raw as T;
      }
    }

    const result = await this.db.exec(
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
    if (this.useMySql) {
      await dbExecute(
        `INSERT INTO app_config (config_key, config_value, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
         config_value = VALUES(config_value),
         updated_at = CURRENT_TIMESTAMP`,
        [key, JSON.stringify(value ?? null)],
        { poolName: this.mysqlPoolName }
      );
      return;
    }

    await this.db.run(
      `INSERT OR REPLACE INTO app_config (config_key, config_value, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)`,
      [key, JSON.stringify(value ?? null)]
    );
    this.saveDatabase();
  }

  async deleteAppConfigByKey(key: string): Promise<void> {
    await this.ready();
    if (this.useMySql) {
      await dbExecute('DELETE FROM app_config WHERE config_key = ?', [key], {
        poolName: this.mysqlPoolName
      });
      return;
    }
    await this.db.run('DELETE FROM app_config WHERE config_key = ?', [key]);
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
    if (this.useMySql) {
      const allRow = await dbQueryOne<any>('SELECT COUNT(*) as total FROM files', [], {
        poolName: this.mysqlPoolName
      });
      counts.all = Number(allRow?.total || 0);
      for (const category of categories) {
        const placeholders = category.exts.map(() => '?').join(',');
        const row = await dbQueryOne<any>(
          `SELECT COUNT(*) as total FROM files WHERE extension IN (${placeholders})`,
          category.exts,
          { poolName: this.mysqlPoolName }
        );
        (counts as any)[category.key] = Number(row?.total || 0);
      }
      const knownExts = categories.flatMap(c => c.exts);
      const knownPlaceholders = knownExts.map(() => '?').join(',');
      const otherRow = await dbQueryOne<any>(
        `SELECT COUNT(*) as total FROM files WHERE extension NOT IN (${knownPlaceholders})`,
        knownExts,
        { poolName: this.mysqlPoolName }
      );
      counts.other = Number(otherRow?.total || 0);
      return counts;
    }
    
    // 获取总数
    const allResult = await this.db.exec('SELECT COUNT(*) FROM files');
    counts.all = allResult[0]?.values[0][0] || 0;
    
    // 获取各分类数量
    for (const category of categories) {
      const placeholders = category.exts.map(() => '?').join(',');
      const result = await this.db.exec(
        `SELECT COUNT(*) FROM files WHERE extension IN (${placeholders})`,
        category.exts
      );
      
      const count = result[0]?.values[0][0] || 0;
      (counts as any)[category.key] = count;
    }
    
    // 计算其他类型
    const knownExts = categories.flatMap(c => c.exts);
    const knownPlaceholders = knownExts.map(() => '?').join(',');
    const otherResult = await this.db.exec(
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
      if (this.useMySql) {
        await dbExecute('DELETE FROM file_contents', [], { poolName: this.mysqlPoolName });
        await dbExecute('DELETE FROM files', [], { poolName: this.mysqlPoolName });
        return;
      }
      // 删除文件内容索引
      await this.db.run('DELETE FROM file_contents');

      // 删除文件索引
      await this.db.run('DELETE FROM files');

      // 保存数据库
      this.saveDatabase();
    } catch (error) {
      console.error('[DatabaseService] Failed to clear all data:', error);
      throw error;
    }
  }


}









