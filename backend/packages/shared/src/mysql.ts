/**
 * MySQL 工具函数
 *
 * 注意：这些函数仅用于数据库初始化阶段（确保数据库存在）。
 * 业务数据访问应统一使用 sequelize-typescript ORM，禁止在 Service/Repository 层使用这些函数。
 */

import mysql from 'mysql2/promise'

export interface MySqlPoolConfig {
  host: string
  port: number
  user: string
  password: string
  database?: string
  waitForConnections?: boolean
  connectionLimit?: number
  queueLimit?: number
}

// 内存中的连接池缓存
const poolCache = new Map<string, mysql.Pool>()

/**
 * 确保 MySQL 数据库存在
 * 使用 mysql2/promise 直接连接，不依赖连接池
 *
 * @param config MySQL 连接配置（不含 database 时连接 root 创建数据库）
 */
export async function ensureMySqlDatabaseExists(config: MySqlPoolConfig): Promise<void> {
  const { database, ...connConfig } = config
  // 不传 database 则连接时不用 --database 参数
  const connection = await mysql.createConnection(connConfig)
  try {
    // 如果传了 database 就创建它
    if (database) {
      await connection.execute(
        `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      )
    }
  } finally {
    await connection.end()
  }
}

/**
 * 创建命名连接池
 * @deprecated 业务代码应使用 sequelize-typescript ORM，禁止新增对 createMySqlPool 的调用
 */
export function createMySqlPool(config: MySqlPoolConfig, name = 'default'): mysql.Pool {
  // 移除 database 字段以支持创建时连接
  const { database, ...poolConfig } = config
  let connectionConfig: mysql.ConnectionOptions = {
    host: poolConfig.host,
    port: poolConfig.port,
    user: poolConfig.user,
    password: poolConfig.password,
    waitForConnections: poolConfig.waitForConnections ?? true,
    connectionLimit: poolConfig.connectionLimit ?? 10,
    queueLimit: poolConfig.queueLimit ?? 0,
  }
  if (database) {
    connectionConfig.database = database
  }
  const pool = mysql.createPool(connectionConfig)
  poolCache.set(name, pool)
  return pool
}

/**
 * 获取命名连接池
 * @deprecated 业务代码应使用 sequelize-typescript ORM，禁止新增对 getMySqlPool 的调用
 */
export function getMySqlPool(name = 'default'): mysql.Pool | undefined {
  return poolCache.get(name)
}

/**
 * 关闭命名连接池
 * @deprecated 业务代码应使用 sequelize-typescript ORM，禁止新增对 closeMySqlPool 的调用
 */
export async function closeMySqlPool(name = 'default'): Promise<void> {
  const pool = poolCache.get(name)
  if (pool) {
    await pool.end()
    poolCache.delete(name)
  }
}

/**
 * 执行查询，返回所有结果
 * @deprecated 业务代码应使用 sequelize-typescript ORM，禁止新增对 query 的调用
 */
export async function query<T = any>(
  sql: string,
  params?: any[],
  options?: { poolName?: string; module?: string; sqlName?: string }
): Promise<T[]> {
  const poolName = options?.poolName ?? 'default'
  const pool = poolCache.get(poolName)
  if (!pool) {
    throw new Error(`[mysql] Pool '${poolName}' not found. Did you call createMySqlPool?`)
  }
  const [rows] = await pool.query(sql, params ?? [])
  return rows as T[]
}

/**
 * 执行查询，返回一条结果
 * @deprecated 业务代码应使用 sequelize-typescript ORM，禁止新增对 queryOne 的调用
 */
export async function queryOne<T = any>(
  sql: string,
  params?: any[],
  options?: { poolName?: string; module?: string; sqlName?: string }
): Promise<T | null> {
  const rows = await query<T>(sql, params, options)
  return rows[0] ?? null
}

/**
 * 执行 DML 语句（INSERT/UPDATE/DELETE）
 * @deprecated 业务代码应使用 sequelize-typescript ORM，禁止新增对 execute 的调用
 */
export async function execute(
  sql: string,
  params?: any[],
  options?: { poolName?: string; module?: string; sqlName?: string }
): Promise<{ affectedRows: number; changedRows: number; insertId?: number }> {
  const poolName = options?.poolName ?? 'default'
  const pool = poolCache.get(poolName)
  if (!pool) {
    throw new Error(`[mysql] Pool '${poolName}' not found. Did you call createMySqlPool?`)
  }
  const [result] = await pool.execute(sql, params ?? [])
  return result as { affectedRows: number; changedRows: number; insertId?: number }
}
