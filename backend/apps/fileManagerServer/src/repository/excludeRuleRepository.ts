import { DatabaseService } from '../services/databaseService';

export interface ExcludeRule {
  id: number;
  rule_type: string;
  pattern: string;
  description: string;
  is_regex: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

export class ExcludeRuleRepository {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<ExcludeRule[]> {
    return this.db.getExcludeRules();
  }

  async create(rule: {
    rule_type?: string;
    pattern: string;
    description?: string;
    is_regex?: boolean;
    priority?: number;
  }): Promise<any> {
    return this.db.addExcludeRule({
      rule_type: rule.rule_type || 'path',
      pattern: rule.pattern,
      description: rule.description,
      is_regex: rule.is_regex,
      priority: rule.priority
    });
  }

  async update(id: number, updates: {
    rule_type?: string;
    pattern?: string;
    description?: string;
    is_regex?: boolean;
    priority?: number;
  }): Promise<number> {
    return this.db.updateExcludeRule(id, updates);
  }

  async deleteOne(id: number): Promise<number> {
    return this.db.deleteExcludeRule(id);
  }
}
