import { DatabaseService } from './databaseService';

export type TaskResult = {
  taskType: 'batch_move' | 'batch_delete' | 'index_scan' | 'dedup_execute';
  successCount: number;
  failedCount: number;
  errorByCode?: Record<string, number>;
  errorByStage?: Record<string, number>;
  durationMs: number;
  detail?: {
    errors?: Array<{
      id: number;
      error: string;
      code?: string;
      stage?: string;
    }>;
  };
};

export class NotificationService {
  private static instance: NotificationService;
  private dbService: DatabaseService;

  private constructor() {
    this.dbService = new DatabaseService();
  }

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  /**
   * 根据任务结果自动推断通知级别
   */
  private inferLevel(successCount: number, failedCount: number): 'success' | 'warning' | 'error' | 'info' {
    if (failedCount === 0) return 'success';
    if (successCount === 0) return 'error';
    return 'warning';
  }

  /**
   * 构建标题文案
   */
  private buildTitle(taskType: string, successCount: number, failedCount: number): string {
    const labelMap: Record<string, string> = {
      batch_move: '批量移动',
      batch_delete: '批量删除',
      index_scan: '索引扫描'
    };
    const label = labelMap[taskType] || taskType;
    return `${label}完成（${successCount} 成功 / ${failedCount} 失败）`;
  }

  /**
   * 记录批量任务结果通知
   */
  async notifyBatchTaskResult(
    taskType: TaskResult['taskType'],
    successCount: number,
    failedCount: number,
    errorByCode: Record<string, number>,
    errors: Array<{ id: number; error: string; code?: string; stage?: string }>,
    durationMs: number,
    extraSummary?: string
  ): Promise<number> {
    const level = this.inferLevel(successCount, failedCount);
    const title = this.buildTitle(taskType, successCount, failedCount);
    const summary = extraSummary || `耗时 ${durationMs}ms`;

    // 限制 errors 最多保存 200 条，避免 payload 过大
    const trimmedErrors = errors.slice(0, 200);
    const payload: TaskResult = {
      taskType,
      successCount,
      failedCount,
      errorByCode,
      durationMs,
      detail: trimmedErrors.length > 0 ? { errors: trimmedErrors } : undefined
    };

    return this.dbService.addNotificationMessage({
      category: taskType,
      level,
      title,
      summary,
      payload_json: JSON.stringify(payload)
    });
  }
}
