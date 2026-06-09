import { ExcludeRule } from '../types';
import { SqliteConnection } from './SqliteConnection';

export class ExcludeRuleRepository {
  private connection: SqliteConnection;

  constructor(connection?: SqliteConnection) {
    this.connection = connection || SqliteConnection.getInstance();
  }

  async getAll(): Promise<ExcludeRule[]> {
    await this.connection.initialize();

    const result = this.connection.execute(
      'SELECT id, pattern, rule_type, is_regex, is_enabled, priority FROM exclude_rules ORDER BY priority DESC'
    );

    if (!result || result.length === 0) return [];

    return result[0].values.map((row: any[]) => ({
      id: row[0],
      pattern: row[1],
      ruleType: row[2],
      isRegex: Boolean(row[3]),
      isEnabled: Boolean(row[4]),
      priority: row[5]
    }));
  }

  async getEnabled(): Promise<ExcludeRule[]> {
    await this.connection.initialize();

    const result = this.connection.execute(
      'SELECT id, pattern, rule_type, is_regex, is_enabled, priority FROM exclude_rules WHERE is_enabled = 1 ORDER BY priority DESC'
    );

    if (!result || result.length === 0) return [];

    return result[0].values.map((row: any[]) => ({
      id: row[0],
      pattern: row[1],
      ruleType: row[2],
      isRegex: Boolean(row[3]),
      isEnabled: Boolean(row[4]),
      priority: row[5]
    }));
  }

  async add(rule: Omit<ExcludeRule, 'id'>): Promise<number> {
    await this.connection.initialize();

    this.connection.run(
      'INSERT INTO exclude_rules (pattern, rule_type, is_regex, is_enabled, priority) VALUES (?, ?, ?, ?, ?)',
      [rule.pattern, rule.ruleType, rule.isRegex ? 1 : 0, rule.isEnabled ? 1 : 0, rule.priority]
    );

    const result = this.connection.execute('SELECT last_insert_rowid()');
    const id = result[0]?.values[0][0] || 0;

    this.connection.saveDatabase();
    return id;
  }

  async update(id: number, updates: Partial<ExcludeRule>): Promise<void> {
    await this.connection.initialize();

    const setParts: string[] = [];
    const params: any[] = [];

    if (updates.pattern !== undefined) {
      setParts.push('pattern = ?');
      params.push(updates.pattern);
    }
    if (updates.ruleType !== undefined) {
      setParts.push('rule_type = ?');
      params.push(updates.ruleType);
    }
    if (updates.isRegex !== undefined) {
      setParts.push('is_regex = ?');
      params.push(updates.isRegex ? 1 : 0);
    }
    if (updates.isEnabled !== undefined) {
      setParts.push('is_enabled = ?');
      params.push(updates.isEnabled ? 1 : 0);
    }
    if (updates.priority !== undefined) {
      setParts.push('priority = ?');
      params.push(updates.priority);
    }

    if (setParts.length === 0) return;

    params.push(id);
    this.connection.run(
      `UPDATE exclude_rules SET ${setParts.join(', ')} WHERE id = ?`,
      params
    );

    this.connection.saveDatabase();
  }

  async delete(id: number): Promise<void> {
    await this.connection.initialize();

    this.connection.run('DELETE FROM exclude_rules WHERE id = ?', [id]);
    this.connection.saveDatabase();
  }

  async addDefaultRules(rules: string[]): Promise<void> {
    await this.connection.initialize();

    for (const pattern of rules) {
      const exists = this.connection.execute(
        'SELECT COUNT(*) FROM exclude_rules WHERE pattern = ? AND rule_type = ?',
        [pattern, 'directory']
      );

      if (exists[0]?.values[0][0] === 0) {
        await this.add({
          pattern,
          ruleType: 'directory',
          isRegex: false,
          isEnabled: true,
          priority: 0
        });
      }
    }
  }
}
