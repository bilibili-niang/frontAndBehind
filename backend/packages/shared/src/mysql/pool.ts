import mysql, { type Pool, type PoolOptions } from 'mysql2/promise';
import type { MySqlConfig } from './types';

const poolStore = new Map<string, Pool>();

function toPoolOptions(config: MySqlConfig): PoolOptions {
  return {
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    waitForConnections: config.waitForConnections ?? true,
    connectionLimit: config.connectionLimit ?? 10,
    queueLimit: config.queueLimit ?? 0,
    enableKeepAlive: config.enableKeepAlive ?? true,
    keepAliveInitialDelay: config.keepAliveInitialDelay ?? 0,
    timezone: config.timezone ?? 'local',
    charset: config.charset ?? 'utf8mb4'
  };
}

export function createMySqlPool(config: MySqlConfig, name: string = 'default'): Pool {
  const existing = poolStore.get(name);
  if (existing) return existing;

  const pool = mysql.createPool(toPoolOptions(config));
  poolStore.set(name, pool);
  return pool;
}

function quoteIdentifier(name: string): string {
  return `\`${String(name).replace(/`/g, '``')}\``;
}

export async function ensureMySqlDatabaseExists(config: MySqlConfig): Promise<void> {
  const database = String(config.database || '').trim();
  if (!database) {
    throw new Error('[mysql] database name is required');
  }

  const conn = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    waitForConnections: true,
    charset: config.charset ?? 'utf8mb4',
    timezone: config.timezone ?? 'local'
  });

  try {
    const sql = `CREATE DATABASE IF NOT EXISTS ${quoteIdentifier(database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;
    await conn.query(sql);
  } finally {
    await conn.end();
  }
}

export function getMySqlPool(name: string = 'default'): Pool {
  const pool = poolStore.get(name);
  if (!pool) {
    throw new Error(`[mysql] pool "${name}" not initialized`);
  }
  return pool;
}

export async function closeMySqlPool(name: string = 'default'): Promise<void> {
  const pool = poolStore.get(name);
  if (!pool) return;
  await pool.end();
  poolStore.delete(name);
}
