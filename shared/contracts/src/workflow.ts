/**
 * Workflow 域契约（前后端单一真源）
 *
 * 迁移自：backend/apps/crossPlatformBackend/src/config/workflowEnums.ts 的运行态枚举与
 *        frontApps/apps/admin/src/constants/workflow.ts 的 META 键集（2026-10-19 LLM 编排平台引入的双端人工同步）。
 * 展示用 RUN_STATUS_META / STEP_STATUS_META（文案 + 颜色）留前端；节点类型 NODE_TYPES 清单留后端
 * （与 service/Workflow/nodeRegistry 执行器注册一一对应，前端无消费方）。
 */

/** 工作流运行实例状态 */
export const RUN_STATUS = {
  RUNNING: 'running',
  SUCCESS: 'success',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
} as const

export type RunStatus = (typeof RUN_STATUS)[keyof typeof RUN_STATUS]

/** 运行步骤状态 */
export const STEP_STATUS = {
  RUNNING: 'running',
  SUCCESS: 'success',
  ERROR: 'error',
  SKIPPED: 'skipped'
} as const

export type StepStatus = (typeof STEP_STATUS)[keyof typeof STEP_STATUS]
