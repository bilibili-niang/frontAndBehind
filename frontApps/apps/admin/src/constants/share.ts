export const SHARE_STATUS = {
  ONLINE: 0,
  OFFLINE: 1,
  DELETED: 2
} as const

export const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3
} as const

export const SHARE_SOURCE_TYPE = {
  MANUAL: 'manual',
  CRAWL: 'crawl'
} as const
