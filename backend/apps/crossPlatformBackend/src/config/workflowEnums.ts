/**
 * Workflow 域枚举常量（2026-10-19 LLM 编排工作流平台）
 * 前端镜像：frontApps/apps/admin/src/constants/workflow.ts——两处需人工保持一致（对齐 shareEnums 惯例）
 */

/** 工作流运行实例状态 */
export const RUN_STATUS = {
  RUNNING: 'running',
  SUCCESS: 'success',
  FAILED: 'failed',
  CANCELLED: 'cancelled'
} as const
export type RunStatus = (typeof RUN_STATUS)[keyof typeof RUN_STATUS]
export const RUN_STATUS_VALUES = ['running', 'success', 'failed', 'cancelled'] as const

/** 运行步骤状态 */
export const STEP_STATUS = {
  RUNNING: 'running',
  SUCCESS: 'success',
  ERROR: 'error',
  SKIPPED: 'skipped'
} as const
export type StepStatus = (typeof STEP_STATUS)[keyof typeof STEP_STATUS]
export const STEP_STATUS_VALUES = ['running', 'success', 'error', 'skipped'] as const

/** 节点类型（16 个，与 service/Workflow/nodeRegistry 的执行器注册一一对应） */
export const NODE_TYPES = [
  'start',
  'condition',
  'output',
  'llm',
  'template',
  'jsonExtract',
  'arrayOps',
  'http',
  'forEach',
  'shareQuery',
  'shareUpdate',
  'mailSend',
  'linkCheckList',
  'linkCheckProbe',
  'linkCheckSummary',
  'aiReview',
  'linkCheck',
  'resupply',
  'notify',
  'linkCheckList',
  'linkCheckProbe',
  'linkCheckSummary',
  'resupplyFind',
  'resupplyOne',
  'dataClean',
  'shareHealth',
  'seoPush',
  'alertCheck',
  'tvFollow',
  'treeRefreshList',
  'treeRefreshOne',
  'metaEnrichList',
  'metaEnrichOne',
  'subflow',
  'panCrawlSearch',
  'panCrawlPersist',
  'quarkDirectUrlWarm',
  'itemAutoMatchList',
  'itemAutoMatchOne',
  'quarkKeepAlive',
  'seoCollectUrls',
  'seoPushEngines',
  'dataCleanCronLogs',
  'dataCleanAppLog',
  'dataCleanReadMessages',
  'dataCleanPurgeDeadNoTree',
  'shareOfflineExpire',
  'shareInvalidPurge',
  'shareTotalStats',
  'contentDedupScan',
  'contentDedupRun',
  'mailReportCollect',
  'mailReportSend',
  'tmdbIngestRound',
  'telegramChannelPull',
  'treeQueueCount',
  'treeStartJob',
  'panCrawlZombieGuard',
  'panCrawlCreateTask',
  'aiReviewBatch'
] as const
export type NodeType = (typeof NODE_TYPES)[number]

/** 邮件模板来源 */
export const MAIL_TEMPLATE_SOURCE = { AI: 'ai', MANUAL: 'manual' } as const
export type MailTemplateSource = (typeof MAIL_TEMPLATE_SOURCE)[keyof typeof MAIL_TEMPLATE_SOURCE]
