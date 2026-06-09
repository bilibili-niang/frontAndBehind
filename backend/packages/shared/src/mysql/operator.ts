import type { PoolConnection } from 'mysql2/promise';
import { getMySqlPool } from './pool';
import type { DbExecuteResult, PageResult, SqlExecOptions } from './types';

function normalizePage(page: number): number {
  const n = Number(page);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
}

function normalizePageSize(pageSize: number): number {
  const n = Number(pageSize);
  if (!Number.isFinite(n) || n <= 0) return 20;
  return Math.min(Math.floor(n), 200);
}

function normalizeDbError(error: unknown, fallbackCode: string): Error {
  const e = error as any;
  const out = new Error(e?.message || 'Database execution failed') as Error & {
    code?: string;
    detail?: unknown;
    retryable?: boolean;
  };
  out.code = e?.code || fallbackCode;
  out.detail = e;
  out.retryable = Boolean(e?.code === 'ER_LOCK_DEADLOCK' || e?.code === 'PROTOCOL_CONNECTION_LOST');
  return out;
}

export async function query<T = any>(
  sql: string,
  params: any[] = [],
  options: SqlExecOptions = {}
): Promise<T[]> {
  try {
    const pool = getMySqlPool(options.poolName);
    const [rows] = await pool.query(sql, params);
    return rows as T[];
  } catch (error) {
    throw normalizeDbError(error, 'DB_QUERY_FAIL');
  }
}

export async function queryOne<T = any>(
  sql: string,
  params: any[] = [],
  options: SqlExecOptions = {}
): Promise<T | null> {
  const rows = await query<T>(sql, params, options);
  return rows[0] ?? null;
}

export async function execute(
  sql: string,
  params: any[] = [],
  options: SqlExecOptions = {}
): Promise<DbExecuteResult> {
  try {
    const pool = getMySqlPool(options.poolName);
    const [result] = await pool.execute(sql, params);
    const payload = result as any;
    return {
      affectedRows: Number(payload?.affectedRows || 0),
      changedRows: Number(payload?.changedRows || 0),
      insertId: payload?.insertId ? Number(payload.insertId) : undefined
    };
  } catch (error) {
    throw normalizeDbError(error, 'DB_EXEC_FAIL');
  }
}

export async function transaction<T>(
  fn: (connection: PoolConnection) => Promise<T>,
  options: SqlExecOptions = {}
): Promise<T> {
  const pool = getMySqlPool(options.poolName);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw normalizeDbError(error, 'DB_TX_FAIL');
  } finally {
    conn.release();
  }
}

export async function paginate<T = any>(args: {
  baseSql: string;
  countSql: string;
  params?: any[];
  page: number;
  pageSize: number;
  options?: SqlExecOptions;
}): Promise<PageResult<T>> {
  const params = args.params ?? [];
  const page = normalizePage(args.page);
  const pageSize = normalizePageSize(args.pageSize);
  const offset = (page - 1) * pageSize;

  const list = await query<T>(`${args.baseSql} LIMIT ? OFFSET ?`, [...params, pageSize, offset], args.options);
  const countRow = await queryOne<{ total: number }>(args.countSql, params, args.options);
  const total = Number(countRow?.total || 0);
  const totalPages = total <= 0 ? 0 : Math.ceil(total / pageSize);

  return {
    list,
    total,
    page,
    pageSize,
    totalPages
  };
}
