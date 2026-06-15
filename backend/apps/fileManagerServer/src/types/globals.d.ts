declare module 'ws';
declare module 'mammoth';
declare module 'sql.js';

declare module '@behind/common' {
  export function normalizePositiveInt(value: unknown, fallback: number): number;

  export function normalizePaginationQuery(
    page?: unknown,
    pageSizeOrSize?: unknown,
    defaultSize?: number
  ): { page: number; pageSize: number; offset: number };

  export function buildPaginationMeta(total: number, page: number, pageSize: number): {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    currentPage: number;
  };

  export function ensureDirSync(targetPath: string): void;

  export function isPathInside(targetPath: string, rootPath: string): boolean;

  export function writeJsonAtomicSync(targetPath: string, value: unknown): void;

  export function writeFileAtomicSync(targetPath: string, content: string | Buffer | Uint8Array): void;

  export function getFileManagerDatabasePath(currentDir?: string): string;

  export function getFileManagerConfigPath(currentDir?: string): string;

  export function createMySqlPool(config: any, name?: string): any;

  export function ensureMySqlDatabaseExists(config: any): Promise<void>;

  export function getMySqlPool(name?: string): any;

  export function closeMySqlPool(name?: string): Promise<void>;

  export function query<T = any>(sql: string, params?: any[], options?: any): Promise<T[]>;

  export function queryOne<T = any>(sql: string, params?: any[], options?: any): Promise<T | null>;

  export function execute(
    sql: string,
    params?: any[],
    options?: any
  ): Promise<{ affectedRows: number; changedRows: number; insertId?: number }>;

  export function runMigrations(migrations: any[], options?: any): Promise<void>;
}

declare module '@koa/cors';
