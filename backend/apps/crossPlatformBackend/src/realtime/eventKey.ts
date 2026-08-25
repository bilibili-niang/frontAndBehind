const PAN_CRAWL_KEY = /^pan-crawl:task:([a-zA-Z0-9_-]+):(status|progress|resource|finished)$/

export const createPanCrawlEventKey = (taskId: string, event: 'status' | 'progress' | 'resource' | 'finished') =>
  `pan-crawl:task:${taskId}:${event}`

export const isAllowedEventKey = (key: string) => PAN_CRAWL_KEY.test(key)

export const parseEventKey = (key: string) => {
  const match = PAN_CRAWL_KEY.exec(key)
  if (!match) return null
  return { namespace: 'pan-crawl', taskId: match[1], event: match[2] as 'status' | 'progress' | 'resource' | 'finished' }
}
