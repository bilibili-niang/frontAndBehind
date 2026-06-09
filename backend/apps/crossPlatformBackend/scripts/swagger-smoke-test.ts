import { addAliases } from 'module-alias'
import path from 'path'

addAliases({
  '@': path.join(__dirname, '../src')
})

import axios from 'axios'
import dotenv from 'dotenv'

dotenv.config()

type Swagger2Spec = {
  basePath?: string
  paths?: Record<string, Record<string, any>>
}

type SmokeResult = {
  method: string
  path: string
  url: string
  status: 'pass' | 'skip' | 'fail'
  httpStatus?: number
  reason?: string
}

const toBaseUrl = () => {
  const base = process.env.API_BASE_URL || process.env.BASE_URL
  if (base && typeof base === 'string') return base.replace(/\/+$/, '')
  const port = process.env.PORT ? Number(process.env.PORT) : 3279
  return `http://localhost:${port}`
}

const candidateSpecUrls = (baseUrl: string) => [
  `${baseUrl}/swagger-json`,
  `${baseUrl}/swagger.json`,
  `${baseUrl}/api/swagger-json`,
  `${baseUrl}/api/swagger.json`
]

const fetchSwaggerSpec = async (baseUrl: string): Promise<Swagger2Spec> => {
  const urls = candidateSpecUrls(baseUrl)
  let lastError: unknown = null
  for (const url of urls) {
    try {
      const res = await axios.get(url, { timeout: 30000 })
      if (res?.data && typeof res.data === 'object') return res.data as Swagger2Spec
    } catch (e) {
      lastError = e
    }
  }
  const err =
    (lastError as any)?.message
      ? JSON.stringify({ message: (lastError as any).message, code: (lastError as any).code })
      : ((lastError as any)?.toString?.() || String(lastError))
  throw new Error(`无法获取 swagger spec（已尝试: ${urls.join(', ')}），最后错误: ${err}`)
}

const extractApiPrefix = (spec: Swagger2Spec) => {
  const basePath = spec?.basePath
  if (!basePath) return ''
  if (basePath === '/') return ''
  return basePath.startsWith('/') ? basePath : `/${basePath}`
}

const isJsonLikeResponse = (data: any) => {
  if (!data) return false
  if (typeof data !== 'object') return false
  if (Array.isArray(data)) return false
  return true
}

const validateStandardResponseShape = (data: any): string | null => {
  if (!isJsonLikeResponse(data)) return null
  const hasCode = Object.prototype.hasOwnProperty.call(data, 'code')
  const hasSuccess = Object.prototype.hasOwnProperty.call(data, 'success')
  const hasMsg = Object.prototype.hasOwnProperty.call(data, 'msg')
  if (hasCode && hasSuccess && hasMsg) return null
  return '响应结构不符合约定（缺少 code/success/msg）'
}

const ensureTestUserAndLogin = async (baseUrl: string, apiPrefix: string) => {
  const userName = process.env.TEST_USER_NAME || 'e2e_test'
  const password = process.env.TEST_USER_PASSWORD || 'e2e_test_123456'

  const createUrl = `${baseUrl}${apiPrefix}/user/create`
  const loginUrl = `${baseUrl}${apiPrefix}/user/login`

  try {
    await axios.post(
      createUrl,
      { userName, password },
      { timeout: 30000, validateStatus: () => true }
    )
  } catch (_) {
  }

  const loginRes = await axios.post(
    loginUrl,
    { userName, password },
    { timeout: 30000, validateStatus: () => true }
  )

  const body = loginRes.data
  const token =
    body?.data?.token ||
    body?.data?.data?.token ||
    body?.token

  if (!token || typeof token !== 'string') {
    const reason = typeof body === 'object' ? JSON.stringify(body) : String(body)
    throw new Error(`登录失败，无法获取 token: ${reason}`)
  }

  return { userName, password, token }
}

const shouldSkipOperation = (routePath: string, method: string, op: any) => {
  const upper = method.toUpperCase()
  if (upper !== 'GET') return '仅对 GET 做自动冒烟'
  if (routePath.startsWith('/swagger')) return '跳过 swagger 自身接口'
  if (routePath.includes('{')) return '跳过包含路径参数的接口'
  if (routePath.includes(':')) return '跳过包含路径参数的接口'
  const params: any[] = Array.isArray(op?.parameters) ? op.parameters : []
  const requiredQuery = params.filter(p => p?.in === 'query' && p?.required === true)
  if (requiredQuery.length > 0) return '跳过包含必填 query 的接口'
  return null
}

async function main() {
  const baseUrl = toBaseUrl()
  const spec = await fetchSwaggerSpec(baseUrl)
  const apiPrefix = extractApiPrefix(spec)
  const { token } = await ensureTestUserAndLogin(baseUrl, apiPrefix)

  const headers = {
    Authorization: `Bearer ${token}`
  }

  const paths = spec?.paths || {}
  const results: SmokeResult[] = []

  for (const routePath of Object.keys(paths)) {
    const methods = paths[routePath] || {}
    for (const method of Object.keys(methods)) {
      const op = methods[method]
      const skipReason = shouldSkipOperation(routePath, method, op)
      const url = `${baseUrl}${apiPrefix}${routePath}`

      if (skipReason) {
        results.push({ method, path: routePath, url, status: 'skip', reason: skipReason })
        continue
      }

      try {
        const res = await axios.request({
          method: 'GET',
          url,
          headers,
          timeout: 30000,
          validateStatus: () => true
        })

        const httpStatus = res.status
        if (httpStatus === 401 || httpStatus === 403) {
          results.push({
            method,
            path: routePath,
            url,
            status: 'skip',
            httpStatus,
            reason: httpStatus === 401 ? '需要登录或 token 无效' : '权限不足（403）'
          })
          continue
        }

        if (httpStatus < 200 || httpStatus >= 300) {
          results.push({ method, path: routePath, url, status: 'fail', httpStatus, reason: '非 2xx 响应' })
          continue
        }

        const shapeError = validateStandardResponseShape(res.data)
        if (shapeError) {
          results.push({ method, path: routePath, url, status: 'fail', httpStatus, reason: shapeError })
          continue
        }

        results.push({ method, path: routePath, url, status: 'pass', httpStatus })
      } catch (e: any) {
        results.push({ method, path: routePath, url, status: 'fail', reason: e?.message || String(e) })
      }
    }
  }

  const pass = results.filter(r => r.status === 'pass').length
  const skip = results.filter(r => r.status === 'skip').length
  const fail = results.filter(r => r.status === 'fail')

  const lines = [
    `baseUrl: ${baseUrl}`,
    `apiPrefix: ${apiPrefix || '(empty)'}`,
    `pass: ${pass}`,
    `skip: ${skip}`,
    `fail: ${fail.length}`
  ]

  console.log(lines.join('\n'))

  if (fail.length > 0) {
    console.log('\nfailed cases:')
    for (const item of fail) {
      console.log(`- [${item.method.toUpperCase()}] ${item.path} (${item.httpStatus ?? '-'}) ${item.reason ?? ''}`)
    }
    process.exit(1)
  }
}

main().catch((e) => {
  const msg = (e as any)?.stack || (e as any)?.message || String(e)
  console.error(msg)
  process.exit(1)
})
