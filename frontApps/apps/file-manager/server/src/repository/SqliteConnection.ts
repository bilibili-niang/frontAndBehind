import fs from 'fs';
import path from 'path';
import initSqlJs from 'sql.js';

export class SqliteConnection {
  private static instance: SqliteConnection | null = null;
  private db: any = null;
  private SQL: any = null;
  private dbPath: string = '';

  private constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  static getInstance(dbPath?: string): SqliteConnection {
    if (!SqliteConnection.instance) {
      const defaultPath = path.join(__dirname, '../../data/superutils.db');
      SqliteConnection.instance = new SqliteConnection(dbPath || defaultPath);
    }
    return SqliteConnection.instance;
  }

  async initialize(): Promise<void> {
    if (this.db) return;

    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.SQL = await initSqlJs({
      locateFile: (file: string) => `https://sql.js.org/dist/${file}`
    });

    if (fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new this.SQL.Database(buffer);
    } else {
      this.db = new this.SQL.Database();
      await this.createTables();
    }
  }

  private async createTables(): Promise<void> {
    const sql = `
      CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        path TEXT NOT NULL,
        extension TEXT,
        size INTEGER,
        created_time INTEGER,
        modified_time INTEGER,
        accessed_time INTEGER,
        is_hidden INTEGER DEFAULT 0,
        is_system INTEGER DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_files_path ON files(path);
      CREATE INDEX IF NOT EXISTS idx_files_name ON files(name);
      CREATE INDEX IF NOT EXISTS idx_files_modified_time ON files(modified_time);
      CREATE INDEX IF NOT EXISTS idx_files_extension ON files(extension);

      CREATE TABLE IF NOT EXISTS exclude_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pattern TEXT NOT NULL,
        rule_type TEXT NOT NULL,
        is_regex INTEGER DEFAULT 0,
        is_enabled INTEGER DEFAULT 1,
        priority INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS app_config (
        config_key TEXT PRIMARY KEY,
        config_value TEXT,
        updated_at INTEGER
      );
    `;

    this.db.run(sql);
    this.saveDatabase();
  }

  execute(sql: string, params?: any[]): any {
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    return this.db.exec(sql, params);
  }

  run(sql: string, params?: any[]): void {
    if (!this.db) {
      throw new Error('Database not initialized');
    }
    this.db.run(sql, params);
  }

  transaction<T>(fn: () => T): T {
    if (!this.db) {
      throw new Error('Database not initialized');
    }

    this.db.run('BEGIN TRANSACTION');
    try {
      const result = fn();
      this.db.run('COMMIT');
      return result;
    } catch (error) {
      this.db.run('ROLLBACK');
      throw error;
    }
  }

  saveDatabase(): void {
    if (!this.db) return;

    try {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      fs.writeFileSync(this.dbPath, buffer);
    } catch (error) {
      console.error('[SqliteConnection] Failed to save database:', error);
    }
  }

  getDb(): any {
    return this.db;
  }

  close(): void {
    if (this.db) {
      this.saveDatabase();
      this.db.close();
      this.db = null;
    }
  }
}
