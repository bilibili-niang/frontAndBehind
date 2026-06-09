export interface MySqlConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  waitForConnections?: boolean;
  connectionLimit?: number;
  queueLimit?: number;
  enableKeepAlive?: boolean;
  keepAliveInitialDelay?: number;
  timezone?: string;
  charset?: string;
}

export interface SqlExecOptions {
  poolName?: string;
  traceId?: string;
  module?: string;
  sqlName?: string;
}

export interface DbExecuteResult {
  affectedRows: number;
  changedRows?: number;
  insertId?: number;
}

export interface PageQuery {
  page: number;
  pageSize: number;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DbErrorShape extends Error {
  code: string;
  detail?: unknown;
  retryable?: boolean;
}
