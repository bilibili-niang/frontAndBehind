/**
 * databaseInit.ts
 *
 * 数据库数据初始化服务
 * 负责数据库的数据准备工作，包括：
 * 1. 确保数据库存在
 * 2. 补建前缀索引
 * 3. 种子数据初始化（使用 Sequelize 模型，不写 raw SQL）
 *
 * 注意：Sequelize ORM 实例的创建由 main.ts 在应用启动时完成，
 *       此处只做数据层面的初始化。种子数据全部通过 Sequelize 模型操作。
 */

import mysql from 'mysql2/promise'
import { DataType } from 'sequelize-typescript'
import { initSequelize } from '../config/sequelize'
import FileOpenConfig from '../schema/fileOpenConfig'
import IndexExcludeRule from '../schema/indexExcludeRule'
import WindowState from '../schema/windowState'
import QrcodeConfig from '../schema/qrcodeConfig'
import RecycleBinConfig from '../schema/recycleBinConfig'

function getEnv(name: string, fallback: string): string {
  const value = process.env[name]
  return value && value.trim() ? value.trim() : fallback
}

function getDbConfig() {
  return {
    host: getEnv('FM_DB_HOST', '127.0.0.1'),
    port: Number(getEnv('FM_DB_PORT', '3306')),
    user: getEnv('FM_DB_USER', 'root'),
    password: getEnv('FM_DB_PASSWORD', '123456'),
    database: getEnv('FM_DB_NAME', 'superutils_file_manager'),
    waitForConnections: true,
    connectionLimit: Number(getEnv('FM_DB_POOL_MAX', '10')),
    queueLimit: 0
  }
}

/**
 * 默认文件打开配置
 * openWith 对应 Schema 中的 openWith 字段（映射至 DB 列 open_with）
 */
const DEFAULT_FILE_OPEN_CONFIGS = [
  { extension: 'txt', openWith: 'editor' },
  { extension: 'md', openWith: 'editor' },
  { extension: 'js', openWith: 'editor' },
  { extension: 'ts', openWith: 'editor' },
  { extension: 'vue', openWith: 'editor' },
  { extension: 'html', openWith: 'editor' },
  { extension: 'css', openWith: 'editor' },
  { extension: 'py', openWith: 'editor' },
  { extension: 'json', openWith: 'editor' },
  { extension: 'yaml', openWith: 'editor' },
  { extension: 'jpg', openWith: 'image' },
  { extension: 'jpeg', openWith: 'image' },
  { extension: 'png', openWith: 'image' },
  { extension: 'gif', openWith: 'image' },
  { extension: 'pdf', openWith: 'pdf' },
  { extension: 'docx', openWith: 'docx' },
  { extension: 'mp4', openWith: 'media' },
  { extension: 'mp3', openWith: 'media' }
]

const DEFAULT_EXCLUDE_RULES = [
  { rule_type: 'directory', pattern: 'node_modules', description: 'Node.js 依赖目录', is_regex: 0 },
  { rule_type: 'directory', pattern: 'bower_components', description: 'Bower 依赖目录', is_regex: 0 },
  { rule_type: 'directory', pattern: '.pnpm', description: 'pnpm 虚拟存储', is_regex: 0 },
  { rule_type: 'directory', pattern: '.yarn', description: 'Yarn 缓存目录', is_regex: 0 },
  { rule_type: 'directory', pattern: '.git', description: 'Git 版本控制', is_regex: 0 },
  { rule_type: 'directory', pattern: 'dist', description: '构建输出目录', is_regex: 0 },
  { rule_type: 'path_pattern', pattern: '\\.log$', description: '日志文件', is_regex: 1 },
  { rule_type: 'path_pattern', pattern: '\\.tmp$', description: '临时文件', is_regex: 1 },
  { rule_type: 'path_pattern', pattern: '\\.bak$', description: '备份文件', is_regex: 1 },
  { rule_type: 'path_pattern', pattern: '\\.lock$', description: '锁文件（不需要索引）', is_regex: 1 }
]

/**
 * 种子数据初始化（使用 Sequelize 模型，不写 raw SQL）
 */
async function seedDefaultData(): Promise<void> {
  // 文件打开配置
  for (const item of DEFAULT_FILE_OPEN_CONFIGS) {
    await FileOpenConfig.findOrCreate({
      where: { extension: item.extension },
      defaults: { openWith: item.openWith }
    })
  }

  // 索引排除规则
  for (const rule of DEFAULT_EXCLUDE_RULES) {
    await IndexExcludeRule.findOrCreate({
      where: { pattern: rule.pattern, rule_type: rule.rule_type },
      defaults: {
        description: rule.description,
        is_regex: !!rule.is_regex
      }
    })
  }

  // 窗口状态（确保 id=1 行存在）
  await WindowState.findOrCreate({ where: { id: 1 as any } })

  // 二维码配置
  await QrcodeConfig.findOrCreate({ where: { id: 1 as any } })

  // 回收站配置
  await RecycleBinConfig.findOrCreate({
    where: { id: 1 as any },
    defaults: { path: '' }
  })
}

export async function ensureDatabase(): Promise<void> {
  const dbConfig = getDbConfig()
  const conn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
  })
  try {
    await conn.execute(
      `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    )
  } finally {
    await conn.end()
  }
}

export async function initializeDatabase(): Promise<void> {
  const seq = initSequelize()
  const qi = seq.getQueryInterface()

  // 步骤0：补建 deleted_at 列（paranoid 软删除要求所有表都有此列）
  // 部分表在 paranoid 模式开启前创建，缺少 deleted_at 列
  const tablesNeedingDeletedAt = [
    'files', 'file_contents', 'file_favorites', 'file_access_history',
    'app_config', 'window_state', 'file_open_config', 'qrcode_config',
    'recycle_bin_config', 'index_exclude_rules', 'search_history',
    'debug_logs', 'dev_error_logs', 'calculator_history', 'qrcode_history',
    'countdowns', 'mock_routes', 'api_docs', 'notification_messages', 'upload_status',
  ]
  for (const tableName of tablesNeedingDeletedAt) {
    try {
      const tableDesc = await qi.describeTable(tableName)
      if (!tableDesc['deleted_at']) {
        await qi.addColumn(tableName, 'deleted_at', {
          type: DataType.DATE,
          allowNull: true,
          comment: '删除时间（软删除）',
        })
        console.log(`[DB Init] Added deleted_at to ${tableName}`)
      }
    } catch (e: any) {
      // 表不存在时忽略，后续 sync 会创建
      if (!e.message.includes('doesn\'t exist') && !e.message.includes('Unknown table')) {
        console.warn(`[DB Init] Warning: could not check deleted_at on ${tableName}:`, e.message)
      }
    }
  }

  // 步骤1：补建前缀索引（使用 QueryInterface，不写 raw SQL）
  // MySQL 前缀索引：对 LONG TEXT / STRING(1024) 字段建索引必须指定前缀长度
  const prefixIndexDefs = [
    {
      name: 'idx_files_path_name',
      tableName: 'files',
      fields: [{ name: 'path', length: 255 }, { name: 'name', length: undefined }],
      unique: true,
    },
    {
      name: 'idx_files_path',
      tableName: 'files',
      fields: [{ name: 'path', length: 255 }],
      unique: false,
    },
    {
      name: 'idx_access_history_path',
      tableName: 'file_access_history',
      fields: [{ name: 'path', length: 255 }],
      unique: false,
    },
    {
      name: 'idx_dev_error_logs_url',
      tableName: 'dev_error_logs',
      fields: [{ name: 'url', length: 255 }],
      unique: false,
    },
  ]

  for (const def of prefixIndexDefs) {
    try {
      await qi.addIndex(def.tableName, {
        name: def.name,
        unique: def.unique,
        fields: def.fields,
      })
    } catch (e: any) {
      // MySQL 错误 1061 = Duplicate key name（索引已存在），忽略
      if (e.message && !e.message.includes('1061') && !e.message.includes('already exists') && !e.message.includes('Duplicate key')) {
        console.warn(`[DB Init] Warning: could not create index ${def.name}:`, e.message)
      }
    }
  }
  console.log('[DB Init] Prefix indexes ensured')

  // 步骤2：插入种子数据
  await seedDefaultData()
  console.log('[DB Init] Seed data initialized successfully')
}

/**
 * 迁移排除规则：确保默认排除规则存在
 */
export async function migrateExcludeRules(): Promise<{ inserted: number; total: number }> {
  let inserted = 0

  for (const rule of DEFAULT_EXCLUDE_RULES) {
    const [record, created] = await IndexExcludeRule.findOrCreate({
      where: { pattern: rule.pattern, rule_type: rule.rule_type },
      defaults: {
        description: rule.description,
        is_regex: !!rule.is_regex
      }
    })
    if (created) inserted++
  }

  const total = await IndexExcludeRule.count()
  return { inserted, total }
}
