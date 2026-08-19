export interface ApiDebugParameter {
  name: string
  in: 'path' | 'query' | 'header' | 'cookie'
  required?: boolean
  description?: string
  schema?: { type?: string; example?: unknown; default?: unknown; [key: string]: unknown }
  example?: unknown
}

export interface ApiDebugAuth {
  type: 'none' | 'bearer' | 'basic' | 'api-key'
  token?: string
  username?: string
  password?: string
  key?: string
  value?: string
  location?: 'header' | 'query'
}

export interface ApiDebugRequestConfig {
  documentId?: number
  method: string
  url: string
  query: Record<string, string>
  pathParams: Record<string, string>
  headers: Record<string, string>
  cookies: Record<string, string>
  body: string
  auth: ApiDebugAuth
  timeoutMs?: number
}

export interface ApiDebugResponse {
  status: number
  statusText: string
  headers: Record<string, string>
  body: string
  contentType: string
  durationMs: number
  sizeBytes: number
  truncated: boolean
}

export interface ApiDebugExecuteResponse {
  success: boolean
  data: ApiDebugResponse
}
