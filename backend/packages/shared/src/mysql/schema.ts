import { execute, transaction } from './operator';
import type { SqlExecOptions } from './types';

export interface MigrationItem {
  id: string;
  up: string | string[];
}

function toStatements(up: string | string[]): string[] {
  return Array.isArray(up) ? up : [up];
}

export async function ensureSchemaMigrationsTable(options: SqlExecOptions = {}): Promise<void> {
  await execute(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      id VARCHAR(128) NOT NULL PRIMARY KEY,
      executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    [],
    options
  );
}

export async function runMigrations(migrations: MigrationItem[], options: SqlExecOptions = {}): Promise<void> {
  await ensureSchemaMigrationsTable(options);

  for (const migration of migrations) {
    await transaction(async (conn) => {
      const [existsRows] = await conn.query('SELECT id FROM schema_migrations WHERE id = ? LIMIT 1', [migration.id]);
      const exists = Array.isArray(existsRows) && existsRows.length > 0;
      if (exists) return;

      const statements = toStatements(migration.up);
      for (const sql of statements) {
        await conn.execute(sql);
      }

      await conn.execute('INSERT INTO schema_migrations (id) VALUES (?)', [migration.id]);
    }, options);
  }
}
