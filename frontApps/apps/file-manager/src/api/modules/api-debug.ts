import { request } from '../client'
import type { ApiDebugExecuteResponse, ApiDebugRequestConfig } from '../types/apiDebug'

function toRecord(values: Record<string, string>) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''))
}

export const apiDebugApi = {
  async execute(config: ApiDebugRequestConfig): Promise<ApiDebugExecuteResponse> {
    return request({
      path: '/api/api-debug/requests/execute',
      method: 'POST',
      body: {
        documentId: config.documentId,
        method: config.method,
        url: config.url,
        query: Object.entries(toRecord(config.query)).map(([key, value]) => ({ key, value, enabled: true })),
        pathParams: toRecord(config.pathParams),
        headers: {
          ...toRecord(config.headers),
          ...getAuthHeaders(config.auth)
        },
        cookies: toRecord(config.cookies),
        body: parseRequestBody(config.body),
        timeoutMs: config.timeoutMs
      }
    })
  }
}

function parseRequestBody(body: string): unknown {
  if (!body.trim()) return undefined
  try { return JSON.parse(body) } catch { return body }
}

function getAuthHeaders(auth: ApiDebugRequestConfig['auth']): Record<string, string> {
  if (auth.type === 'bearer' && auth.token) return { Authorization: `Bearer ${auth.token}` }
  if (auth.type === 'basic' && (auth.username || auth.password)) {
    return { Authorization: `Basic ${btoa(`${auth.username || ''}:${auth.password || ''}`)}` }
  }
  if (auth.type === 'api-key' && auth.location === 'header' && auth.key && auth.value) {
    return { [auth.key]: auth.value }
  }
  return {}
}
