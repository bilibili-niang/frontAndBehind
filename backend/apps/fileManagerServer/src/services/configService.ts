import fs from 'fs/promises';
import path from 'path';
import {
  closeMySqlPool,
  createMySqlPool,
  getFileManagerConfigPath,
  queryOne
} from '@behind/common';

export interface Config {
  mysql: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  };
  indexing: {
    excludeC: boolean;
    excludeNodeModules: boolean;
    lastIndexed: string | null;
    schedule: string;
  };
  theme?: string;
  activeTab?: string;
}

const CONFIG_FILE = getFileManagerConfigPath();

export class ConfigService {
  async loadConfig(): Promise<Config | null> {
    try {
      const data = await fs.readFile(CONFIG_FILE, 'utf-8');
      return JSON.parse(data);
    } catch {
      return {
        mysql: {
          host: 'localhost',
          port: 3306,
          username: 'root',
          password: '123456',
          database: 'superutils_file_manager'
        },
        indexing: {
          excludeC: true,
          excludeNodeModules: true,
          lastIndexed: null,
          schedule: ''
        }
      };
    }
  }

  async saveConfig(config: Config): Promise<void> {
    await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
  }

  async testDatabaseConnection(config: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  }): Promise<boolean> {
    const poolName = '__fm_test_connection__';
    try {
      createMySqlPool(
        {
          host: config.host,
          port: config.port,
          user: config.username,
          password: config.password,
          database: config.database,
          waitForConnections: true,
          connectionLimit: 1,
          queueLimit: 0
        },
        poolName
      );

      const row = await queryOne<{ ok: number }>('SELECT 1 AS ok', [], {
        poolName,
        module: 'configService',
        sqlName: 'test-database-connection'
      });

      await closeMySqlPool(poolName);
      return Number(row?.ok) === 1;
    } catch (error) {
      try {
        await closeMySqlPool(poolName);
      } catch {
        // ignore close errors
      }
      console.error('Database connection test failed:', error);
      return false;
    }
  }

  /**
   * 获取数据库统计信息
   */
  async getDatabaseStats(): Promise<{
    dbPath: string
    fileSizeBytes: number
    fileSizeMB: number
    tableCounts: Record<string, number>
    lastIndexed: string | null
  }> {
    // 获取数据库文件路径
    const dbConfig = process.env.FM_DB_NAME || 'superutils_file_manager'
    const dbHost = process.env.FM_DB_HOST || '127.0.0.1'
    const dbPort = process.env.FM_DB_PORT || '3306'

    // MySQL 的数据文件通常在 /var/lib/mysql 或 C:\ProgramData\MySQL 等位置
    // 这里返回连接信息而不是文件路径
    const dbPath = `${dbHost}:${dbPort}/${dbConfig}`

    // 获取表统计
    const tableCounts: Record<string, number> = {}

    try {
      const tables = [
        'files', 'file_contents', 'file_access_history',
        'search_history', 'debug_logs', 'dev_error_logs',
        'calculator_history', 'qrcode_history', 'countdown',
        'mock_routes', 'api_docs', 'notification_messages',
        'file_thumbnails'
      ]

      for (const table of tables) {
        try {
          const result = await queryOne<{ count: number }>(
            `SELECT COUNT(*) as count FROM \`${table}\``,
            [],
            { poolName: 'default', module: 'configService', sqlName: `count-${table}` }
          )
          tableCounts[table] = Number(result?.count) || 0
        } catch {
          // 表可能不存在
          tableCounts[table] = 0
        }
      }
    } catch (error) {
      console.error('Failed to get table counts:', error)
    }

    // 获取最后索引时间（files 表中 modified_time 的最大值）
    let lastIndexed: string | null = null
    try {
      const lastRow = await queryOne<{ last_indexed: string | null }>(
        'SELECT MAX(modified_time) as last_indexed FROM files WHERE modified_time IS NOT NULL',
        [],
        { poolName: 'default', module: 'configService', sqlName: 'last-indexed-time' }
      )
      lastIndexed = lastRow?.last_indexed ?? null
    } catch (error) {
      console.error('Failed to get last indexed time:', error)
    }

    return {
      dbPath,
      fileSizeBytes: 0,
      fileSizeMB: 0,
      tableCounts,
      lastIndexed
    }
  }
}

