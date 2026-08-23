import { computed, ref } from 'vue'
import { apiDebugApi } from '@/api'
import type { ApiDebugAuth, ApiDebugParameter, ApiDebugRequestConfig, ApiDebugResponse } from '@/api/types/apiDebug'
import { getExampleValue, getParameterLocation, getRequestBodyExample, joinApiUrl, mergeParameters } from './useApiDocParser'

export interface DebugRequestState {
  path: string
  method: string
  operation: any
  parameters: ApiDebugParameter[]
  baseUrl: string
  pathParams: Record<string, string>
  query: Record<string, string>
  headers: Record<string, string>
  cookies: Record<string, string>
  body: string
  auth: ApiDebugAuth
}

export function useApiDebugRequest() {
  const selectedPath = ref('')
  const selectedMethod = ref('')
  const selectedOperation = ref<any | null>(null)
  const parameters = ref<ApiDebugParameter[]>([])
  const baseUrl = ref('')
  const pathParams = ref<Record<string, string>>({})
  const query = ref<Record<string, string>>({})
  const headers = ref<Record<string, string>>({})
  const cookies = ref<Record<string, string>>({})
  const body = ref('')
  const auth = ref<ApiDebugAuth>({ type: 'none' })
  const isExecuting = ref(false)
  const error = ref('')
  const response = ref<ApiDebugResponse | null>(null)
  let abortController: AbortController | null = null

  const requestUrl = computed(() => joinApiUrl(baseUrl.value, selectedPath.value))

  function selectOperation(openapiDoc: any, path: string, method: string, documentId?: number) {
    const operation = openapiDoc?.paths?.[path]?.[method.toLowerCase()]
    selectedPath.value = path
    selectedMethod.value = method.toUpperCase()
    selectedOperation.value = operation
    parameters.value = mergeParameters(openapiDoc, path, operation)
    pathParams.value = {}
    query.value = {}
    headers.value = {}
    cookies.value = {}
    parameters.value.forEach(parameter => {
      const target = getParameterLocation(parameter)
      const targetMap = target === 'pathParams' ? pathParams : target === 'query' ? query : target === 'headers' ? headers : cookies
      targetMap.value[parameter.name] = getExampleValue(parameter.schema, parameter)
    })
    body.value = getRequestBodyExample(operation)
    auth.value = { type: 'none' }
    error.value = ''
    response.value = null
    return { documentId }
  }

  function snapshot(): DebugRequestState {
    return {
      path: selectedPath.value,
      method: selectedMethod.value,
      operation: selectedOperation.value,
      parameters: parameters.value,
      baseUrl: baseUrl.value,
      pathParams: { ...pathParams.value },
      query: { ...query.value },
      headers: { ...headers.value },
      cookies: { ...cookies.value },
      body: body.value,
      auth: { ...auth.value }
    }
  }

  function restore(state: DebugRequestState | null) {
    if (!state) return
    selectedPath.value = state.path
    selectedMethod.value = state.method
    selectedOperation.value = state.operation
    parameters.value = state.parameters
    baseUrl.value = state.baseUrl
    pathParams.value = { ...state.pathParams }
    query.value = { ...state.query }
    headers.value = { ...state.headers }
    cookies.value = { ...state.cookies }
    body.value = state.body
    auth.value = { ...state.auth }
    error.value = ''
    response.value = null
  }

  function setBaseUrl(value: string) {
    baseUrl.value = value
  }

  function buildConfig(documentId?: number): ApiDebugRequestConfig {
    return {
      documentId,
      method: selectedMethod.value,
      url: requestUrl.value,
      query: query.value,
      pathParams: pathParams.value,
      headers: headers.value,
      cookies: cookies.value,
      body: body.value,
      auth: auth.value,
      timeoutMs: 30_000
    }
  }

  async function execute(documentId?: number) {
    if (!selectedOperation.value) {
      error.value = '请先选择一个接口'
      return
    }
    if (!baseUrl.value.trim()) {
      error.value = '请先填写 Base URL'
      return
    }
    const unresolved = `${requestUrl.value} ${Object.values(pathParams.value).join(' ')}`.match(/\{[^}]+\}/g)
    if (unresolved?.length) {
      error.value = `请填写路径参数: ${unresolved.join(', ')}`
      return
    }

    abortController?.abort()
    abortController = new AbortController()
    isExecuting.value = true
    error.value = ''
    response.value = null
    try {
      const result = await apiDebugApi.execute(buildConfig(documentId))
      response.value = result.data
    } catch (requestError: any) {
      error.value = requestError?.message || '请求失败'
    } finally {
      isExecuting.value = false
      abortController = null
    }
  }

  function cancel() {
    abortController?.abort()
    isExecuting.value = false
  }

  return {
    selectedPath,
    selectedMethod,
    selectedOperation,
    parameters,
    baseUrl,
    pathParams,
    query,
    headers,
    cookies,
    body,
    auth,
    requestUrl,
    isExecuting,
    error,
    response,
    selectOperation,
    setBaseUrl,
    snapshot,
    restore,
    execute,
    cancel
  }
}
