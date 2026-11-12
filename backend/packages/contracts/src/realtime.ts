/**
 * WS 实时通道契约（前后端单一真源）
 *
 * 迁移自：backend/apps/crossPlatformBackend/src/realtime/eventKey.ts 的 eventKey 前缀字面值
 * （此前在「白名单正则 + 构造函数」双份重复，前端 constants/share.ts 仅镜像 4 前缀、
 * 其余订阅处硬编码字符串，不一致 = 订阅被 isAllowedEventKey 白名单静默拒绝）。
 *
 * 前缀语义与后端 isAllowedEventKey 白名单一一对应；SHARE_META_ENRICH 后端构造函数在用
 * （MetaEnrichService），但其白名单正则历史上有意废弃（不入 isAllowedEventKey），照旧保持。
 * buildEventKey 为纯字符串拼装函数，零依赖。
 */

/** WS topic 前缀（9 种白名单前缀 + meta-enrich 活跃构造前缀） */
export const WS_EVENT = {
  PAN_CRAWL: 'pan-crawl',
  WORKFLOW_RUN: 'workflow:run',
  SHARE_LINK_CHECK: 'share:link-check',
  SHARE_TMDB_ENRICH: 'share:tmdb-enrich',
  SHARE_FILE_TREE_REFRESH: 'share:file-tree-refresh',
  SHARE_EXCEL_IMPORT: 'share:excel-import',
  SHARE_ITEM_ENRICH: 'share:item-enrich',
  SHARE_AI_REVIEW: 'share:ai-review',
  SHARE_META_ENRICH: 'share:meta-enrich',
  USER_MESSAGE: 'user-message',
  MARKET_EVENTS: 'market:events',
  MARKET_GOLD: 'market:gold'
} as const

export type WsEventPrefix = (typeof WS_EVENT)[keyof typeof WS_EVENT]

/** 通用任务型事件 phase（share:* 系） */
export type WsTaskEventPhase = 'progress' | 'finished'

/** pan-crawl 任务专属 phase（多 resource 快照事件） */
export type WsPanCrawlPhase = 'status' | 'progress' | 'resource' | 'finished'

/** 拼装订阅 key：prefix:id:phase；无 phase（workflow:run / user-message）时为 prefix:id */
export const buildEventKey = (prefix: string, id: string, phase?: string): string =>
  phase === undefined ? `${prefix}:${id}` : `${prefix}:${id}:${phase}`
