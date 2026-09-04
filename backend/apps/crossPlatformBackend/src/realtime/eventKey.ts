const PAN_CRAWL_KEY = /^pan-crawl:task:([a-zA-Z0-9_-]+):(status|progress|resource|finished)$/
const SHARE_LINK_CHECK_KEY = /^share:link-check:([a-zA-Z0-9_-]+):(progress|finished)$/

export const createPanCrawlEventKey = (taskId: string, event: 'status' | 'progress' | 'resource' | 'finished') =>
  `pan-crawl:task:${taskId}:${event}`

export const createShareLinkCheckEventKey = (jobId: string, event: 'progress' | 'finished') =>
  `share:link-check:${jobId}:${event}`

export const isAllowedEventKey = (key: string) => PAN_CRAWL_KEY.test(key) || SHARE_LINK_CHECK_KEY.test(key)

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
  return null
}
