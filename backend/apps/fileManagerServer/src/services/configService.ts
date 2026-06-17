import fs from 'fs/promises'
import { Sequelize, fn, col, ModelStatic } from 'sequelize'
import { getFileManagerConfigPath } from '@behind/common'
import File from '../schema/file'
import FileContent from '../schema/fileContent'
import FileAccessHistory from '../schema/fileAccessHistory'
import SearchHistory from '../schema/searchHistory'
import DebugLog from '../schema/debugLog'
import DevErrorLog from '../schema/devErrorLog'
import CalculatorHistory from '../schema/calculatorHistory'
import QrcodeHistory from '../schema/qrcodeHistory'
import Countdown from '../schema/countdown'
import MockRoute from '../schema/mockRoute'
import ApiDoc from '../schema/apiDoc'
import NotificationMessage from '../schema/notificationMessage'
import FileThumbnail from '../schema/fileThumbnail'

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

const CONFIG_FILE = getFileManagerConfigPath()

// 统计表映射：模型类 → 导出时的表名列名
const TABLE_MODELS: Array<{ tableName: string; model: ModelStatic<any> }> = [
  { tableName: 'files', model: File },
  { tableName: 'file_contents', model: FileContent },
  { tableName: 'file_access_history', model: FileAccessHistory },
  { tableName: 'search_history', model: SearchHistory },
  { tableName: 'debug_logs', model: DebugLog },
  { tableName: 'dev_error_logs', model: DevErrorLog },
  { tableName: 'calculator_history', model: CalculatorHistory },
  { tableName: 'qrcode_history', model: QrcodeHistory },
  { tableName: 'countdowns', model: Countdown },
  { tableName: 'mock_routes', model: MockRoute },
  { tableName: 'api_docs', model: ApiDoc },
  { tableName: 'notification_messages', model: NotificationMessage },
  { tableName: 'file_thumbnails', model: FileThumbnail },
]

export class ConfigService {
  async loadConfig(): Promise<Config | null> {
    try {
      const data = await fs.readFile(CONFIG_FILE, 'utf-8')
      return JSON.parse(data)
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
      }
    }
  }

  async saveConfig(config: Config): Promise<void> {
    await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8')
  }

  async testDatabaseConnection(config: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
  }): Promise<boolean> {
    let tempSeq: Sequelize | null = null
    try {
      tempSeq = new Sequelize(config.database, config.username, config.password, {
        dialect: 'mysql',
        host: config.host,
        port: config.port,
        logging: false,
      })
      await tempSeq.authenticate()
      return true
    } catch (error) {
      console.error('Database connection test failed:', error)
      return false
    } finally {
      if (tempSeq) {
        await tempSeq.close()
      }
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
    const dbConfig = process.env.FM_DB_NAME || 'superutils_file_manager'
    const dbHost = process.env.FM_DB_HOST || '127.0.0.1'
    const dbPort = process.env.FM_DB_PORT || '3306'

    const dbPath = `${dbHost}:${dbPort}/${dbConfig}`
    const tableCounts: Record<string, number> = {}

    // 获取表统计（使用 Sequelize 模型 count）
    for (const { tableName, model } of TABLE_MODELS) {
      try {
        const count = await (model as ModelStatic<any>).count()
        tableCounts[tableName] = count as number
      } catch {
        tableCounts[tableName] = 0
      }
    }

    // 获取最后索引时间（files 表中 modified_time 的最大值）
    let lastIndexed: string | null = null
    try {
      const result = await (File as ModelStatic<any>).findOne({
        attributes: [[fn('MAX', col('modified_time')), 'last_indexed']],
        raw: true,
      })
      lastIndexed = (result as any)?.last_indexed ?? null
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

