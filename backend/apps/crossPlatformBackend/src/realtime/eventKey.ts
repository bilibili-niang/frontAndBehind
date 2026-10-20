const PAN_CRAWL_KEY = /^pan-crawl:task:([a-zA-Z0-9_-]+):(status|progress|resource|finished)$/
// 工作流运行事件（2026-10-19 LLM 编排平台）：runId 为数值自增
const WORKFLOW_RUN_KEY = /^workflow:run:([0-9]+)$/
const SHARE_LINK_CHECK_KEY = /^share:link-check:([a-zA-Z0-9_-]+):(progress|finished)$/
const SHARE_TMDB_ENRICH_KEY = /^share:tmdb-enrich:([a-zA-Z0-9_-]+):(progress|finished)$/
const SHARE_FILE_TREE_REFRESH_KEY = /^share:file-tree-refresh:([a-zA-Z0-9_-]+):(progress|finished)$/
const SHARE_EXCEL_IMPORT_KEY = /^share:excel-import:([a-zA-Z0-9_-]+):(progress|finished)$/
const SHARE_ITEM_ENRICH_KEY = /^share:item-enrich:([a-zA-Z0-9_-]+):(progress|finished)$/
const SHARE_AI_REVIEW_KEY = /^share:ai-review:([a-zA-Z0-9_-]+):(progress|finished)$/
const _SHARE_META_ENRICH_KEY = /^share:meta-enrich:([a-zA-Z0-9_-]+):(progress|finished)$/
const USER_MESSAGE_KEY = /^user-message:([a-zA-Z0-9_-]+)$/

export const createPanCrawlEventKey = (taskId: string, event: 'status' | 'progress' | 'resource' | 'finished') =>
  `pan-crawl:task:${taskId}:${event}`

export const createShareLinkCheckEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:link-check:${jobId}:${event}`

export const createShareTmdbEnrichEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:tmdb-enrich:${jobId}:${event}`

export const createShareFileTreeRefreshEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:file-tree-refresh:${jobId}:${event}`

export const createShareExcelImportEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:excel-import:${jobId}:${event}`

export const createShareItemEnrichEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:item-enrich:${jobId}:${event}`

export const createShareAiReviewEventKey = (runId: string, event: 'progress' | 'finished') =>
  `share:ai-review:${runId}:${event}`

export const createShareMetaEnrichEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:meta-enrich:${jobId}:${event}`

export const createUserMessageEventKey = (userId: string) => `user-message:${userId}`

export const isAllowedEventKey = (key: string) =>
  PAN_CRAWL_KEY.test(key) || WORKFLOW_RUN_KEY.test(key) || SHARE_LINK_CHECK_KEY.test(key) || SHARE_TMDB_ENRICH_KEY.test(key) || SHARE_FILE_TREE_REFRESH_KEY.test(key) || SHARE_EXCEL_IMPORT_KEY.test(key) || SHARE_ITEM_ENRICH_KEY.test(key) || SHARE_AI_REVIEW_KEY.test(key) || USER_MESSAGE_KEY.test(key)

export const parseEventKey = (key: string) => {
  const panCrawlMatch = PAN_CRAWL_KEY.exec(key)
  if (panCrawlMatch) {
    return {
      namespace: 'pan-crawl',
      taskId: panCrawlMatch[1],
      event: panCrawlMatch[2] as 'status' | 'progress' | 'resource' | 'finished'
    }
  }
  const linkCheckMatch = SHARE_LINK_CHECK_KEY.exec(key)
  if (linkCheckMatch) {
    return { namespace: 'share-link-check', jobId: linkCheckMatch[1], event: linkCheckMatch[2] as 'progress' | 'finished' }
  }
  const tmdbEnrichMatch = SHARE_TMDB_ENRICH_KEY.exec(key)
  if (tmdbEnrichMatch) {
    return { namespace: 'share-tmdb-enrich', jobId: tmdbEnrichMatch[1], event: tmdbEnrichMatch[2] as 'progress' | 'finished' }
  }
  const fileTreeRefreshMatch = SHARE_FILE_TREE_REFRESH_KEY.exec(key)
  if (fileTreeRefreshMatch) {
    return { namespace: 'share-file-tree-refresh', jobId: fileTreeRefreshMatch[1], event: fileTreeRefreshMatch[2] as 'progress' | 'finished' }
  }
  const excelImportMatch = SHARE_EXCEL_IMPORT_KEY.exec(key)
  if (excelImportMatch) {
    return { namespace: 'share-excel-import', jobId: excelImportMatch[1], event: excelImportMatch[2] as 'progress' | 'finished' }
  }
  const itemEnrichMatch = SHARE_ITEM_ENRICH_KEY.exec(key)
  if (itemEnrichMatch) {
    return { namespace: 'share-item-enrich', jobId: itemEnrichMatch[1], event: itemEnrichMatch[2] as 'progress' | 'finished' }
  }
  const aiReviewMatch = SHARE_AI_REVIEW_KEY.exec(key)
  if (aiReviewMatch) {
    return { namespace: 'share-ai-review', runId: aiReviewMatch[1], event: aiReviewMatch[2] as 'progress' | 'finished' }
  }
  return null
}
