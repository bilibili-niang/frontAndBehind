import { SqliteConnection } from './SqliteConnection';

export interface PhotoLibrary {
  id: number;
  name: string;
  path: string;
  isEnabled: boolean;
  scanStatus: 'idle' | 'scanning' | 'completed' | 'error';
  lastScanAt: string | null;
  fileCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoItem {
  id: number;
  libraryId: number;
  name: string;
  path: string;
  folderName: string;
  extension: string;
  size: number;
  type: 'image' | 'video';
  width?: number;
  height?: number;
  duration?: number;
  createdTime?: string;
  modifiedTime?: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PhotoTag {
  id: number;
  name: string;
  type: 'author' | 'collection' | 'general';
  usageCount: number;
  createdAt: string;
}

export interface PhotoItemWithTags extends PhotoItem {
  tags: PhotoTag[];
}

export interface PhotoQueryOptions {
  libraryId?: number;
  type?: 'image' | 'video';
  keyword?: string;
  tagIds?: number[];
  folderName?: string;
  page?: number;
  pageSize?: number;
}

export interface PagedResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export class PhotoRepository {
  private connection: SqliteConnection;

  constructor(connection?: SqliteConnection) {
    this.connection = connection || SqliteConnection.getInstance();
  }

  // ==================== PhotoLibrary CRUD ====================

  async getAllLibraries(): Promise<PhotoLibrary[]> {
    await this.connection.initialize();
    const result = this.connection.execute(
      `SELECT * FROM photo_libraries ORDER BY created_at DESC`
    );
    if (!result?.[0]?.values) return [];

    const columns = result[0].columns;
    return result[0].values.map((row: any[]) => this.mapLibraryRow(row, columns));
  }

  async getLibraryById(id: number): Promise<PhotoLibrary | null> {
    await this.connection.initialize();
    const result = this.connection.execute(
      `SELECT * FROM photo_libraries WHERE id = ?`,
      [id]
    );
    if (!result?.[0]?.values?.[0]) return null;

    const columns = result[0].columns;
    return this.mapLibraryRow(result[0].values[0], columns);
  }

  async createLibrary(library: Omit<PhotoLibrary, 'id' | 'createdAt' | 'updatedAt'>): Promise<number> {
    await this.connection.initialize();

    const result = this.connection.execute(
      `INSERT INTO photo_libraries (name, path, is_enabled, scan_status, last_scan_at, file_count)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        library.name,
        library.path,
        library.isEnabled ? 1 : 0,
        library.scanStatus,
        library.lastScanAt,
        library.fileCount
      ]
    );

    this.connection.saveDatabase();
    return result[0]?.insertId || 0;
  }

  async updateLibrary(id: number, updates: Partial<PhotoLibrary>): Promise<boolean> {
    await this.connection.initialize();

    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.path !== undefined) {
      fields.push('path = ?');
      values.push(updates.path);
    }
    if (updates.isEnabled !== undefined) {
      fields.push('is_enabled = ?');
      values.push(updates.isEnabled ? 1 : 0);
    }
    if (updates.scanStatus !== undefined) {
      fields.push('scan_status = ?');
      values.push(updates.scanStatus);
    }
    if (updates.lastScanAt !== undefined) {
      fields.push('last_scan_at = ?');
      values.push(updates.lastScanAt);
    }
    if (updates.fileCount !== undefined) {
      fields.push('file_count = ?');
      values.push(updates.fileCount);
    }

    if (fields.length === 0) return false;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    this.connection.run(
      `UPDATE photo_libraries SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    this.connection.saveDatabase();
    return true;
  }

  async deleteLibrary(id: number): Promise<boolean> {
    await this.connection.initialize();

    // 先删除关联的条目标签
    this.connection.run(
      `DELETE FROM photo_item_tags WHERE photo_id IN (SELECT id FROM photo_items WHERE library_id = ?)`,
      [id]
    );

    // 删除条目
    this.connection.run(
      `DELETE FROM photo_items WHERE library_id = ?`,
      [id]
    );

    // 删除库
    this.connection.run(
      `DELETE FROM photo_libraries WHERE id = ?`,
      [id]
    );

    this.connection.saveDatabase();
    return true;
  }

  // ==================== PhotoItem CRUD ====================

  async getItemsByLibrary(libraryId: number): Promise<PhotoItem[]> {
    await this.connection.initialize();
    const result = this.connection.execute(
      `SELECT * FROM photo_items WHERE library_id = ? AND is_deleted = 0 ORDER BY modified_time DESC`,
      [libraryId]
    );
    if (!result?.[0]?.values) return [];

    const columns = result[0].columns;
    return result[0].values.map((row: any[]) => this.mapItemRow(row, columns));
  }

  async queryItems(options: PhotoQueryOptions): Promise<PagedResult<PhotoItem>> {
    await this.connection.initialize();

    const page = Math.max(1, options.page || 1);
    const pageSize = Math.min(100, Math.max(1, options.pageSize || 20));
    const offset = (page - 1) * pageSize;

    const conditions: string[] = ['is_deleted = 0'];
    const params: any[] = [];

    if (options.libraryId !== undefined) {
      conditions.push('library_id = ?');
      params.push(options.libraryId);
    }

    if (options.type) {
      conditions.push('type = ?');
      params.push(options.type);
    }

    if (options.keyword) {
      conditions.push('(name LIKE ? OR folder_name LIKE ?)');
      const likeParam = `%${options.keyword}%`;
      params.push(likeParam, likeParam);
    }

    if (options.folderName) {
      conditions.push('folder_name = ?');
      params.push(options.folderName);
    }

    // 如果有标签筛选，需要关联查询
    let tagJoin = '';
    if (options.tagIds && options.tagIds.length > 0) {
      const placeholders = options.tagIds.map(() => '?').join(',');
      tagJoin = `AND id IN (
        SELECT photo_id FROM photo_item_tags 
        WHERE tag_id IN (${placeholders})
        GROUP BY photo_id 
        HAVING COUNT(DISTINCT tag_id) = ${options.tagIds.length}
      )`;
      params.push(...options.tagIds);
    }

    const whereClause = conditions.join(' AND ');

    // 查询总数
    const countResult = this.connection.execute(
      `SELECT COUNT(*) as total FROM photo_items WHERE ${whereClause} ${tagJoin}`,
      params
    );
    const total = Number(countResult?.[0]?.values?.[0]?.[0] || 0);

    // 查询数据
    const queryParams = [...params, pageSize, offset];
    const result = this.connection.execute(
      `SELECT * FROM photo_items WHERE ${whereClause} ${tagJoin}
       ORDER BY modified_time DESC LIMIT ? OFFSET ?`,
      queryParams
    );

    const list = result?.[0]?.values
      ? result[0].values.map((row: any[]) => this.mapItemRow(row, result[0].columns))
      : [];

    return { list, total, page, pageSize };
  }

  async getItemById(id: number): Promise<PhotoItemWithTags | null> {
    await this.connection.initialize();

    const result = this.connection.execute(
      `SELECT * FROM photo_items WHERE id = ? AND is_deleted = 0`,
      [id]
    );
    if (!result?.[0]?.values?.[0]) return null;

    const columns = result[0].columns;
    const item = this.mapItemRow(result[0].values[0], columns);

    // 获取标签
    const tagsResult = this.connection.execute(
      `SELECT t.* FROM photo_tags t
       INNER JOIN photo_item_tags pit ON t.id = pit.tag_id
       WHERE pit.photo_id = ?`,
      [id]
    );

    const tags = tagsResult?.[0]?.values
      ? tagsResult[0].values.map((row: any[]) => this.mapTagRow(row, tagsResult[0].columns))
      : [];

    return { ...item, tags };
  }

  async createItem(item: Omit<PhotoItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<number> {
    await this.connection.initialize();

    const result = this.connection.execute(
      `INSERT INTO photo_items 
       (library_id, name, path, folder_name, extension, size, type, width, height, duration, created_time, modified_time, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.libraryId,
        item.name,
        item.path,
        item.folderName,
        item.extension,
        item.size,
        item.type,
        item.width,
        item.height,
        item.duration,
        item.createdTime,
        item.modifiedTime,
        item.isDeleted ? 1 : 0
      ]
    );

    return result[0]?.insertId || 0;
  }

  async createItemsBatch(items: Omit<PhotoItem, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<number> {
    if (items.length === 0) return 0;

    await this.connection.initialize();

    let insertedCount = 0;

    this.connection.transaction(() => {
      for (const item of items) {
        try {
          this.connection.run(
            `INSERT OR IGNORE INTO photo_items 
             (library_id, name, path, folder_name, extension, size, type, width, height, duration, created_time, modified_time, is_deleted)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              item.libraryId,
              item.name,
              item.path,
              item.folderName,
              item.extension,
              item.size,
              item.type,
              item.width,
              item.height,
              item.duration,
              item.createdTime,
              item.modifiedTime,
              item.isDeleted ? 1 : 0
            ]
          );
          insertedCount++;
        } catch (err) {
          // 忽略重复项
        }
      }
    });

    this.connection.saveDatabase();
    return insertedCount;
  }

  async updateItem(id: number, updates: Partial<PhotoItem>): Promise<boolean> {
    await this.connection.initialize();

    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.path !== undefined) {
      fields.push('path = ?');
      values.push(updates.path);
    }
    if (updates.folderName !== undefined) {
      fields.push('folder_name = ?');
      values.push(updates.folderName);
    }
    if (updates.extension !== undefined) {
      fields.push('extension = ?');
      values.push(updates.extension);
    }
    if (updates.size !== undefined) {
      fields.push('size = ?');
      values.push(updates.size);
    }
    if (updates.type !== undefined) {
      fields.push('type = ?');
      values.push(updates.type);
    }
    if (updates.width !== undefined) {
      fields.push('width = ?');
      values.push(updates.width);
    }
    if (updates.height !== undefined) {
      fields.push('height = ?');
      values.push(updates.height);
    }
    if (updates.duration !== undefined) {
      fields.push('duration = ?');
      values.push(updates.duration);
    }
    if (updates.isDeleted !== undefined) {
      fields.push('is_deleted = ?');
      values.push(updates.isDeleted ? 1 : 0);
    }

    if (fields.length === 0) return false;

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    this.connection.run(
      `UPDATE photo_items SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    this.connection.saveDatabase();
    return true;
  }

  async deleteItem(id: number): Promise<boolean> {
    await this.connection.initialize();

    // 软删除
    this.connection.run(
      `UPDATE photo_items SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [id]
    );

    this.connection.saveDatabase();
    return true;
  }

  async deleteItemsByLibrary(libraryId: number): Promise<boolean> {
    await this.connection.initialize();

    // 删除关联标签
    this.connection.run(
      `DELETE FROM photo_item_tags WHERE photo_id IN (SELECT id FROM photo_items WHERE library_id = ?)`,
      [libraryId]
    );

    // 删除条目
    this.connection.run(
      `DELETE FROM photo_items WHERE library_id = ?`,
      [libraryId]
    );

    this.connection.saveDatabase();
    return true;
  }

  async getExistingPaths(libraryId: number): Promise<Set<string>> {
    await this.connection.initialize();

    const result = this.connection.execute(
      `SELECT path, name FROM photo_items WHERE library_id = ? AND is_deleted = 0`,
      [libraryId]
    );

    const paths = new Set<string>();
    if (result?.[0]?.values) {
      for (const row of result[0].values) {
        const path = row[0];
        const name = row[1];
        paths.add(`${path}\\${name}`.toLowerCase());
      }
    }

    return paths;
  }

  // ==================== PhotoTag CRUD ====================

  async getAllTags(): Promise<PhotoTag[]> {
    await this.connection.initialize();
    const result = this.connection.execute(
      `SELECT * FROM photo_tags ORDER BY usage_count DESC, name ASC`
    );
    if (!result?.[0]?.values) return [];

    const columns = result[0].columns;
    return result[0].values.map((row: any[]) => this.mapTagRow(row, columns));
  }

  async getTagsByType(type: PhotoTag['type']): Promise<PhotoTag[]> {
    await this.connection.initialize();
    const result = this.connection.execute(
      `SELECT * FROM photo_tags WHERE type = ? ORDER BY usage_count DESC, name ASC`,
      [type]
    );
    if (!result?.[0]?.values) return [];

    const columns = result[0].columns;
    return result[0].values.map((row: any[]) => this.mapTagRow(row, columns));
  }

  async getOrCreateTag(name: string, type: PhotoTag['type'] = 'general'): Promise<number> {
    await this.connection.initialize();

    // 先查询
    const existing = this.connection.execute(
      `SELECT id FROM photo_tags WHERE name = ?`,
      [name]
    );

    if (existing?.[0]?.values?.[0]) {
      return existing[0].values[0][0];
    }

    // 创建新标签
    const result = this.connection.execute(
      `INSERT INTO photo_tags (name, type, usage_count) VALUES (?, ?, 0)`,
      [name, type]
    );

    return result[0]?.insertId || 0;
  }

  async addTagToItem(photoId: number, tagId: number): Promise<boolean> {
    await this.connection.initialize();

    try {
      this.connection.run(
        `INSERT OR IGNORE INTO photo_item_tags (photo_id, tag_id) VALUES (?, ?)`,
        [photoId, tagId]
      );

      // 更新标签使用计数
      this.connection.run(
        `UPDATE photo_tags SET usage_count = usage_count + 1 WHERE id = ?`,
        [tagId]
      );

      this.connection.saveDatabase();
      return true;
    } catch {
      return false;
    }
  }

  async removeTagFromItem(photoId: number, tagId: number): Promise<boolean> {
    await this.connection.initialize();

    this.connection.run(
      `DELETE FROM photo_item_tags WHERE photo_id = ? AND tag_id = ?`,
      [photoId, tagId]
    );

    // 更新标签使用计数
    this.connection.run(
      `UPDATE photo_tags SET usage_count = MAX(0, usage_count - 1) WHERE id = ?`,
      [tagId]
    );

    this.connection.saveDatabase();
    return true;
  }

  async getItemTags(photoId: number): Promise<PhotoTag[]> {
    await this.connection.initialize();

    const result = this.connection.execute(
      `SELECT t.* FROM photo_tags t
       INNER JOIN photo_item_tags pit ON t.id = pit.tag_id
       WHERE pit.photo_id = ?`,
      [photoId]
    );

    if (!result?.[0]?.values) return [];

    const columns = result[0].columns;
    return result[0].values.map((row: any[]) => this.mapTagRow(row, columns));
  }

  async getFoldersByLibrary(libraryId: number): Promise<string[]> {
    await this.connection.initialize();

    const result = this.connection.execute(
      `SELECT DISTINCT folder_name FROM photo_items 
       WHERE library_id = ? AND is_deleted = 0 
       ORDER BY folder_name ASC`,
      [libraryId]
    );

    if (!result?.[0]?.values) return [];

    return result[0].values.map((row: any[]) => row[0]);
  }

  // ==================== Helper Methods ====================

  private mapLibraryRow(row: any[], columns: string[]): PhotoLibrary {
    const get = (name: string) => row[columns.indexOf(name)];
    return {
      id: get('id'),
      name: get('name'),
      path: get('path'),
      isEnabled: get('is_enabled') === 1,
      scanStatus: get('scan_status'),
      lastScanAt: get('last_scan_at'),
      fileCount: get('file_count') || 0,
      createdAt: get('created_at'),
      updatedAt: get('updated_at')
    };
  }

  private mapItemRow(row: any[], columns: string[]): PhotoItem {
    const get = (name: string) => row[columns.indexOf(name)];
    return {
      id: get('id'),
      libraryId: get('library_id'),
      name: get('name'),
      path: get('path'),
      folderName: get('folder_name'),
      extension: get('extension'),
      size: get('size') || 0,
      type: get('type'),
      width: get('width'),
      height: get('height'),
      duration: get('duration'),
      createdTime: get('created_time'),
      modifiedTime: get('modified_time'),
      isDeleted: get('is_deleted') === 1,
      createdAt: get('created_at'),
      updatedAt: get('updated_at')
    };
  }

  private mapTagRow(row: any[], columns: string[]): PhotoTag {
    const get = (name: string) => row[columns.indexOf(name)];
    return {
      id: get('id'),
      name: get('name'),
      type: get('type'),
      usageCount: get('usage_count') || 0,
      createdAt: get('created_at')
    };
  }
}
