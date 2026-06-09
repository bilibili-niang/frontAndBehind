import {
  excludeRuleSequelizeRepo,
  calculatorHistorySequelizeRepo,
  recycleBinConfigSequelizeRepo,
  qrcodeConfigSequelizeRepo,
  qrcodeHistorySequelizeRepo,
  countdownSequelizeRepo,
} from '../repository/sequelize';
import type { PageRequest, PageResult } from '../types/pagination';

/**
 * tools 域 Service
 * 负责工具相关业务逻辑（计算器历史、二维码、倒计时、排除规则、回收站配置）
 * 替代 DatabaseService 中的 tools 相关方法
 */
export interface CalculatorHistoryItem {
  id: number;
  expression: string;
  result: string;
  created_at: string;
}

export interface QrcodeConfig {
  id: number;
  base_url: string;
  time_api_url: string;
  append_time: boolean;
  qr_size: number;
  error_correction_level: string;
  updated_at: string;
}

export interface QrcodeHistoryItem {
  id: number;
  base_url: string;
  time_api_url: string;
  generated_url: string;
  append_time: boolean;
  qr_size: number;
  error_correction_level: string;
  created_at: string;
}

export interface CountdownItem {
  id: number;
  title: string;
  date: string | null;
  time: string | null;
  repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  created_at: string;
  updated_at: string;
}

export class ToolsService {

  // ==================== 排除规则 ====================

  async getExcludeRules(req?: PageRequest): Promise<PageResult<any>> {
    const result = await excludeRuleSequelizeRepo.findPage(req || {});
    return {
      ...result,
      records: result.records.map((r: any) => ({
        id: Number(r.id),
        rule_type: String(r.rule_type),
        pattern: String(r.pattern),
        description: String(r.description || ''),
        is_regex: Boolean(r.is_regex),
        is_enabled: Boolean(r.is_enabled),
        priority: Number(r.priority || 0),
        created_at: String(r.createdAt),
        updated_at: String(r.updated_at)
      }))
    };
  }

  async getEnabledExcludeRules(): Promise<Array<{ rule_type: string; pattern: string; is_regex: boolean }>> {
    const records = await excludeRuleSequelizeRepo.findEnabled();
    return records.map((r: any) => ({
      rule_type: String(r.rule_type),
      pattern: String(r.pattern),
      is_regex: Boolean(r.is_regex)
    }));
  }

  async addExcludeRule(rule: {
    rule_type: "directory" | "path_pattern" | undefined;
    pattern: string;
    description?: string;
    is_regex?: boolean;
    priority?: number;
  }): Promise<number> {
    const created = await excludeRuleSequelizeRepo.createRule(rule);
    return Number(created.id);
  }

  async updateExcludeRule(id: number, updates: {
    rule_type?: "directory" | "path_pattern" | undefined;
    pattern?: string;
    description?: string;
    is_regex?: boolean;
    is_enabled?: boolean;
    priority?: number;
  }): Promise<number> {
    await excludeRuleSequelizeRepo.updateRule(BigInt(id), updates);
    return 1;
  }

  async deleteExcludeRule(id: number): Promise<number> {
    const deleted = await excludeRuleSequelizeRepo.deleteRule(BigInt(id));
    return deleted;
  }

  // ==================== 计算器历史 ====================

  async getCalculatorHistory(req?: PageRequest): Promise<PageResult<CalculatorHistoryItem>> {
    const result = await calculatorHistorySequelizeRepo.findPage(req || {});
    return {
      ...result,
      records: result.records.map((r: any) => ({
        id: Number(r.id),
        expression: String(r.expression),
        result: String(r.result),
        created_at: String(r.createdAt)
      }))
    };
  }

  async addCalculatorHistory(expression: string, result: string): Promise<void> {
    await calculatorHistorySequelizeRepo.createRecord({ expression, result });
  }

  async deleteCalculatorHistory(id: number): Promise<number> {
    const deleted = await calculatorHistorySequelizeRepo.deleteById(BigInt(id));
    return deleted;
  }

  async clearCalculatorHistory(): Promise<void> {
    await calculatorHistorySequelizeRepo.clearAll();
  }

  // ==================== 二维码配置 ====================

  async getQrcodeConfig(): Promise<QrcodeConfig | null> {
    const row = await qrcodeConfigSequelizeRepo.get();
    if (!row) return null;
    return {
      id: Number(row.id),
      base_url: String(row.base_url || ''),
      time_api_url: String(row.time_api_url || ''),
      append_time: Boolean(row.append_time),
      qr_size: Number(row.qr_size || 0),
      error_correction_level: String(row.error_correction_level || ''),
      updated_at: String(row.updatedAt || '')
    };
  }

  async saveQrcodeConfig(config: {
    base_url?: string;
    time_api_url?: string;
    append_time?: boolean;
    qr_size?: number;
    error_correction_level?: string;
  }): Promise<void> {
    await qrcodeConfigSequelizeRepo.save({
      base_url: config.base_url,
      time_api_url: config.time_api_url,
      append_time: config.append_time,
      qr_size: config.qr_size,
      error_correction_level: config.error_correction_level,
    });
  }

  // ==================== 二维码历史 ====================

  async getQrcodeHistory(req?: PageRequest): Promise<PageResult<QrcodeHistoryItem>> {
    const result = await qrcodeHistorySequelizeRepo.findPage(req || {});
    return {
      ...result,
      records: result.records.map((r: any) => ({
        id: Number(r.id),
        base_url: String(r.base_url || ''),
        time_api_url: String(r.time_api_url || ''),
        generated_url: String(r.generated_url || ''),
        append_time: Boolean(r.append_time),
        qr_size: Number(r.qr_size || 0),
        error_correction_level: String(r.error_correction_level || ''),
        created_at: String(r.createdAt)
      }))
    };
  }

  async addQrcodeHistory(history: {
    base_url: string;
    time_api_url?: string;
    generated_url: string;
    append_time: boolean;
    qr_size: number;
    error_correction_level: string;
  }): Promise<number> {
    const created = await qrcodeHistorySequelizeRepo.createRecord(history);
    return Number(created.id);
  }

  async deleteQrcodeHistory(id: number): Promise<number> {
    const deleted = await qrcodeHistorySequelizeRepo.deleteById(BigInt(id));
    return deleted;
  }

  async clearQrcodeHistory(): Promise<void> {
    await qrcodeHistorySequelizeRepo.clearAll();
  }

  // ==================== 倒计时 ====================

  async getCountdowns(req?: PageRequest): Promise<PageResult<CountdownItem>> {
    const result = await countdownSequelizeRepo.findPage(req || {});
    return {
      ...result,
      records: result.records.map((r: any) => ({
        id: Number(r.id),
        title: String(r.title || ''),
        date: r.date,
        time: r.time,
        repeat: (r.repeat || 'none') as CountdownItem['repeat'],
        created_at: String(r.created_at || ''),
        updated_at: String(r.updated_at || '')
      }))
    };
  }

  async addCountdown(countdown: {
    title: string;
    date?: string | null;
    time?: string | null;
    repeat?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  }): Promise<number> {
    const created = await countdownSequelizeRepo.createRecord(countdown);
    return Number(created.id);
  }

  async updateCountdown(id: number, countdown: {
    title?: string;
    date?: string | null;
    time?: string | null;
    repeat?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  }): Promise<number> {
    await countdownSequelizeRepo.updateById(BigInt(id), {
      title: countdown.title,
      date: countdown.date,
      time: countdown.time,
      repeat: countdown.repeat,
    });
    return 1;
  }

  async deleteCountdown(id: number): Promise<number> {
    const deleted = await countdownSequelizeRepo.deleteById(BigInt(id));
    return deleted;
  }

  // ==================== 回收站配置 ====================

  async getRecycleBinConfig(): Promise<any | null> {
    return recycleBinConfigSequelizeRepo.get();
  }

  async saveRecycleBinConfig(config: any): Promise<void> {
    const path = config?.path ?? config?.path ?? '';
    await recycleBinConfigSequelizeRepo.save(path);
  }
}

export const toolsService = new ToolsService();
