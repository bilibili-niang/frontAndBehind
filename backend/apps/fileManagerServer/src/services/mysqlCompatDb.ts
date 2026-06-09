import type { Pool } from 'mysql2/promise';

type ExecResult = Array<{ columns: string[]; values: any[][] }>;

function normalizeSql(sql: string): string {
  let out = sql.trim();
  out = out.replace(/"repeat"/g, '`repeat`');
  out = out.replace(/\bVACUUM\b/gi, 'SELECT 1');
  return out;
}

export class MySqlCompatDb {
  private readonly pool: Pool;
  private lastInsertId = 0;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  async run(sql: string, params: any[] = []): Promise<void> {
    const normalized = normalizeSql(sql);
    const [result] = await this.pool.execute(normalized, params);
    const insertId = (result as any)?.insertId;
    if (insertId) this.lastInsertId = Number(insertId);
  }

  async exec(sql: string, params: any[] = []): Promise<ExecResult> {
    const normalized = normalizeSql(sql);

    if (/SELECT\s+last_insert_rowid\(\)/i.test(normalized)) {
      return [{ columns: ['last_insert_rowid()'], values: [[this.lastInsertId]] }];
    }

    const [rows] = await this.pool.query(normalized, params);
    if (!Array.isArray(rows)) return [];
    if (rows.length === 0) return [{ columns: [], values: [] }];

    const first = rows[0] as Record<string, any>;
    const columns = Object.keys(first);
    const values = (rows as Array<Record<string, any>>).map((row) => columns.map((c) => row[c]));
    return [{ columns, values }];
  }

  prepare(sql: string): { run: (...args: any[]) => Promise<void> } {
    return {
      run: async (...args: any[]) => {
        await this.run(sql, args);
      }
    };
  }

  export(): Uint8Array {
    return new Uint8Array();
  }
}

