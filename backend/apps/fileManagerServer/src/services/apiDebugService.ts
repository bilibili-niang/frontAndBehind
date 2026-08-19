import { executeApiDebugRequest as executeOutboundRequest, type ApiDebugRequest } from './apiDebugHttpClient'

export interface ApiDebugExecuteInput extends ApiDebugRequest {
  documentId?: number
  query?: Array<{ key: string; value: string; enabled?: boolean }>
  pathParams?: Record<string, string>
}

function appendQuery(url: string, query: ApiDebugExecuteInput['query']): string {
  if (!query?.length) return url
  const target = new URL(url)
  query.filter(item => item.enabled !== false && item.key).forEach(item => target.searchParams.set(item.key, item.value))
  return target.toString()
}

function replacePathParams(url: string, pathParams: ApiDebugExecuteInput['pathParams']): string {
  if (!pathParams) return url
  return url.replace(/\{([^}]+)\}/g, (_, key: string) => encodeURIComponent(pathParams[key] ?? `{${key}}`))
}

export async function executeApiDebugRequest(input: ApiDebugExecuteInput) {
  const url = appendQuery(replacePathParams(input.url, input.pathParams), input.query)
  return executeOutboundRequest({
    method: input.method,
    url,
    headers: input.headers,
    cookies: input.cookies,
    body: input.body,
    timeoutMs: input.timeoutMs
  })
}
