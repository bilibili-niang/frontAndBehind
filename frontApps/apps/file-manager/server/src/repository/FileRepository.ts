import { FileRecord, QueryOptions, PagedResult } from '../types';
import { SqliteConnection } from './SqliteConnection';

export class FileRepository {
  private connection: SqliteConnection;

  constructor(connection?: SqliteConnection) {
    this.connection = connection || SqliteConnection.getInstance();
  }

  async insertBatch(files: FileRecord[]): Promise<void> {
    if (files.length === 0) return;

    await this.connection.initialize();

    this.connection.transaction(() => {
      for (const file of files) {
        this.connection.run(
          `INSERT OR REPLACE INTO files 
           (id, name, path, extension, size, created_time, modified_time, accessed_time, is_hidden, is_system)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            file.id,
            file.name,
            file.path,
            file.extension,
            file.size,
            file.createdTime,
            file.modifiedTime,
            file.accessedTime,
            file.isHidden ? 1 : 0,
            file.isSystem ? 1 : 0
          ]
        );
      }
    });

    this.connection.saveDatabase();
  }

  async updateBatch(files: FileRecord[]): Promise<void> {
    if (files.length === 0) return;

    await this.connection.initialize();

    this.connection.transaction(() => {
      for (const file of files) {
        this.connection.run(
          `UPDATE files SET
           name = ?, path = ?, extension = ?, size = ?,
           created_time = ?, modified_time = ?, accessed_time = ?,
           is_hidden = ?, is_system = ?
           WHERE id = ?`,
          [
            file.name,
            file.path,
            file.extension,
            file.size,
            file.createdTime,
            file.modifiedTime,
            file.accessedTime,
            file.isHidden ? 1 : 0,
            file.isSystem ? 1 : 0,
            file.id
          ]
        );
      }
    });

    this.connection.saveDatabase();
  }

  async deleteBatch(fileIds: string[]): Promise<void> {
    if (fileIds.length === 0) return;

    await this.connection.initialize();

    const placeholders = fileIds.map(() => '?').join(',');
    this.connection.run(
      `DELETE FROM files WHERE id IN (${placeholders})`,
      fileIds
    );

    this.connection.saveDatabase();
  }

  async loadAll(): Promise<FileRecord[]> {
    await this.connection.initialize();

    const result = this.connection.execute('SELECT * FROM files');
    if (!result || result.length === 0) return [];

    return result[0].values.map((row: any[]) => ({
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      createdTime: row[5],
      modifiedTime: row[6],
      accessedTime: row[7],
      isHidden: Boolean(row[8]),
      isSystem: Boolean(row[9])
    }));
  }

  async query(options?: QueryOptions): Promise<PagedResult<FileRecord>> {
    await this.connection.initialize();

    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;
    const sortBy = options?.sortBy ?? 'modified_time';
    const sortOrder = options?.sortOrder ?? 'DESC';

    let sql = `SELECT * FROM files ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`;
    const params: any[] = [limit, offset];

    const result = this.connection.execute(sql, params);
    const countResult = this.connection.execute('SELECT COUNT(*) FROM files');

    const files = result[0]?.values.map((row: any[]) => ({
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      createdTime: row[5],
      modifiedTime: row[6],
      accessedTime: row[7],
      isHidden: Boolean(row[8]),
      isSystem: Boolean(row[9])
    })) || [];

    const total = countResult[0]?.values[0][0] || 0;

    return {
      data: files,
      total,
      page: Math.floor(offset / limit) + 1,
      pageSize: limit
    };
  }

  async getById(id: string): Promise<FileRecord | null> {
    await this.connection.initialize();

    const result = this.connection.execute('SELECT * FROM files WHERE id = ?', [id]);
    if (!result || result.length === 0 || result[0].values.length === 0) {
      return null;
    }

    const row = result[0].values[0];
    return {
      id: row[0],
      name: row[1],
      path: row[2],
      extension: row[3],
      size: row[4],
      createdTime: row[5],
      modifiedTime: row[6],
      accessedTime: row[7],
      isHidden: Boolean(row[8]),
      isSystem: Boolean(row[9])
    };
  }

  async getStats(): Promise<{ totalFiles: number; totalSize: number }> {
    await this.connection.initialize();

    const result = this.connection.execute(
      'SELECT COUNT(*) as count, COALESCE(SUM(size), 0) as size FROM files'
    );

    if (!result || result.length === 0) {
      return { totalFiles: 0, totalSize: 0 };
    }

    const row = result[0].values[0];
    return {
      totalFiles: row[0],
      totalSize: row[1]
    };
  }

  async clear(): Promise<void> {
    await this.connection.initialize();

    this.connection.run('DELETE FROM files');
    this.connection.saveDatabase();
  }
}
