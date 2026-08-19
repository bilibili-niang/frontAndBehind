import type { ApiDebugParameter } from '@/api/types/apiDebug'

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'])

export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

export function joinApiUrl(baseUrl: string, path: string): string {
  const normalizedBase = normalizeBaseUrl(baseUrl)
  const normalizedPath = path.trim().replace(/^\/+/, '')
  return normalizedBase ? `${normalizedBase}/${normalizedPath}` : `/${normalizedPath}`
}

export function getServerUrl(openapiDoc: any): string {
  const server = openapiDoc?.servers?.[0]
  return typeof server === 'string' ? server : server?.url || ''
}

export function getOperation(openapiDoc: any, path: string, method: string): any | null {
  const operation = openapiDoc?.paths?.[path]?.[method.toLowerCase()]
  return operation && HTTP_METHODS.has(method.toLowerCase()) ? operation : null
}

export function mergeParameters(openapiDoc: any, path: string, operation: any): ApiDebugParameter[] {
  const parameters = [...(openapiDoc?.paths?.[path]?.parameters || []), ...(operation?.parameters || [])]
  const merged = new Map<string, ApiDebugParameter>()
  parameters.forEach((parameter: ApiDebugParameter) => {
    if (parameter?.name && parameter.in) merged.set(`${parameter.in}:${parameter.name}`, parameter)
  })
  return Array.from(merged.values())
}

export function getExampleValue(schema: any, parameter?: any): string {
  const value = parameter?.example ?? schema?.example ?? schema?.default
  if (value !== undefined && value !== null) return String(value)
  if (schema?.type === 'integer' || schema?.type === 'number') return '0'
  if (schema?.type === 'boolean') return 'false'
  if (schema?.type === 'array') return '[]'
  if (schema?.type === 'object') return '{}'
  return ''
}

function exampleFromSchema(schema: any): unknown {
  if (!schema) return {}
  if (schema.example !== undefined) return schema.example
  if (schema.default !== undefined) return schema.default
  if (schema.type === 'object' || schema.properties) {
    return Object.fromEntries(Object.entries(schema.properties || {}).map(([key, child]) => [key, exampleFromSchema(child)]))
  }
  if (schema.type === 'array') return [exampleFromSchema(schema.items)]
  if (schema.type === 'integer' || schema.type === 'number') return 0
  if (schema.type === 'boolean') return false
  return ''
}

export function getRequestBodyExample(operation: any): string {
  const content = operation?.requestBody?.content?.['application/json']
  if (!content) return ''
  const example = content.example ?? exampleFromSchema(content.schema)
  try { return JSON.stringify(example, null, 2) } catch { return '' }
}

export function getParameterLocation(parameter: ApiDebugParameter): 'pathParams' | 'query' | 'headers' | 'cookies' {
  if (parameter.in === 'path') return 'pathParams'
  if (parameter.in === 'header') return 'headers'
  if (parameter.in === 'cookie') return 'cookies'
  return 'query'
}
