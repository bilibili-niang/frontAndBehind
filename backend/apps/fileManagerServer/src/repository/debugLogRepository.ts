import { DatabaseService } from '../services/databaseService';

export interface DebugLog {
  id: number;
  component: string;
  message: string;
  data: any;
  created_at: string;
}

export interface DevErrorLog {
  id?: number;
  url: string;
  method: string;
  request_params?: string;
  request_body?: string;
  response_status: number;
  response_body?: string;
  error_message?: string;
  component?: string;
  created_at?: string;
}

export class DebugLogRepository {
  constructor(private readonly db: DatabaseService) {}

  async add(component: string, message: string, data?: any): Promise<void> {
    await this.db.addDebugLog(component, message, data);
  }

  async findMany(component?: string, limit: number = 100): Promise<DebugLog[]> {
    return this.db.getDebugLogs(component, limit);
  }

  async clearAll(): Promise<void> {
    await this.db.clearDebugLogs();
  }

  async addDevError(error: Partial<DevErrorLog>): Promise<void> {
    await this.db.addDevErrorLog({
      url: error.url || '',
      method: error.method || 'GET',
      request_params: error.request_params,
      request_body: error.request_body,
      response_status: error.response_status || 500,
      response_body: error.response_body,
      error_message: error.error_message
    } as any);
  }

  async findDevErrors(page: number = 1, pageSize: number = 20): Promise<{
    logs: DevErrorLog[];
    total: number;
  }> {
    return this.db.getDevErrorLogs(page, pageSize);
  }

  async clearDevErrors(): Promise<void> {
    await this.db.clearDevErrorLogs();
  }
}
