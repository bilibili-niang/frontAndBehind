/**
 * 定时任务基类
 *
 * 来源：.docs/08-26/定时任务系统需求实现文档.md §6.2.1
 *
 * 子类需实现：name / type / description / execute / getConfigSchema
 * 可选覆写：preCheck / postProcess
 */
import type { JobContext, JobResult, ConfigSchema } from '../types'

export abstract class BaseJob {
  abstract name: string
  abstract type: string
  abstract description: string

  /**
   * 执行任务（子类实现）
   * @param config 任务配置
   * @param context 执行上下文
   * @returns 执行结果
   */
  abstract execute(config: any, context: JobContext): Promise<JobResult>

  /**
   * 任务前置检查（可选，返回 false 则跳过本次执行）
   */
  async preCheck(config: any): Promise<boolean> {
    void config
    return true
  }

  /**
   * 任务后置处理（可选）
   */
  async postProcess(result: JobResult): Promise<void> {
    void result
  }

  /**
   * 实时进度摘要（可选覆写）：定时任务列表「当前进度」列数据源，无进度概念的任务不覆写
   */
  async getLiveProgress(): Promise<string | null> {
    return null
  }

  /**
   * 获取任务配置 Schema（用于前端表单生成，GET /api/cron/job-types）
   */
  abstract getConfigSchema(): ConfigSchema

  /**
   * 按 Schema 校验配置（required / number 边界）
   */
  validateConfig(config: any): { valid: boolean; errors: string[] } {
    const schema = this.getConfigSchema()
    const errors: string[] = []
    const target = config || {}

    for (const field of schema.fields) {
      const value = target[field.key]

      if (field.required && (value === undefined || value === null || value === '')) {
        errors.push(`${field.label} 是必填项`)
        continue
      }

      if (value === undefined || value === null || value === '') continue

      if (field.type === 'number') {
        const num = Number(value)
        if (Number.isNaN(num)) {
          errors.push(`${field.label} 必须是数字`)
        } else {
          if (field.min !== undefined && num < field.min) {
            errors.push(`${field.label} 不能小于 ${field.min}`)
          }
          if (field.max !== undefined && num > field.max) {
            errors.push(`${field.label} 不能大于 ${field.max}`)
          }
        }
      }

      if (field.type === 'select' && field.options && !field.multiple) {
        if (!field.options.some(opt => String(opt.value) === String(value))) {
          errors.push(`${field.label} 的值无效`)
        }
      }
    }

    return { valid: errors.length === 0, errors }
  }
}
