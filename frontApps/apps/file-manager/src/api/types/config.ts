/**
 * 配置相关类型
 */

/**
 * 数据库配置
 */
export interface DatabaseConfig {
  type: 'sqlite' | 'mysql' | 'postgres'
  host?: string
  port?: number
  username?: string
  password?: string
  database?: string
  charset?: string
}

/**
 * 应用配置
 */
export interface AppConfig {
  mysql: {
    host: string
    port: number
    username: string
    password: string
    database: string
  }
  indexing: {
    excludeC: boolean
    excludeNodeModules: boolean
    lastIndexed: string | null
    schedule: string
  }
  paths?: {
    recycleBinPath?: string
  }
  theme?: string
  activeTab?: string
}

/**
 * 排除规则
 */
export interface ExcludeRule {
  id?: number
  pattern: string
  type: 'file' | 'directory' | 'extension'
  enabled: boolean
}

/**
 * 文件管理项目的排除规则记录
 */
export interface LocalExcludeRule {
  id: number
  rule_type: 'directory' | 'path_pattern'
  pattern: string
  description: string
  is_regex: boolean
  is_enabled: boolean
  priority: number
}

/**
 * 排除规则表单提交数据
 */
export interface ExcludeRuleFormPayload {
  rule_type: 'directory' | 'path_pattern'
  pattern: string
  description: string
  is_regex: boolean
}

/**
 * 调试日志项
 */
export interface DebugLogItem {
  id?: number
  component: string
  message: string
  data?: any
  created_at?: string
}

/**
 * 配置响应
 */
export interface ConfigResponse {
  success: boolean
  config?: AppConfig
  message?: string
}

/**
 * 数据库连接测试结果
 */
export interface DbTestResult {
  success: boolean
  message: string
}
