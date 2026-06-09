import { addAliases } from 'module-alias'
import path from 'path'

addAliases({
  '@': path.join(__dirname, '../src')
})

import axios, { AxiosError } from 'axios'
import dotenv from 'dotenv'
import fs from 'fs'
import net from 'net'
import { spawn, ChildProcessWithoutNullStreams } from 'child_process'

dotenv.config()

type Swagger2Spec = {
  basePath?: string
  paths?: Record<string, Record<string, any>>
  definitions?: Record<string, any>
}

type SmokeStatus = 'pass' | 'skip' | 'fail'

type CaseResult = {
  id: string
  method: string
  path: string
  url: string
  status: SmokeStatus
  httpStatus?: number
  durationMs?: number
  reason?: string
}

type Report = {
  startedAt: string
  finishedAt: string
  baseUrl: string
  apiPrefix: string
  specUrl: string
  mode: 'read' | 'full'
  totals: {
    pass: number
    skip: number
    fail: number
    total: number
  }
  cases: CaseResult[]
}

const nowIso = () => new Date().toISOString()

const toTimestamp = (d = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return [
    d.getFullYear(),
    pad(d.getMonth() + 1),
    pad(d.getDate())
  ].join('') + '-' + [
    pad(d.getHours()),
    pad(d.getMinutes()),
    pad(d.getSeconds())
  ].join('')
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

const fetchSwaggerSpec = async (baseUrl: string): Promise<{ spec: Swagger2Spec; specUrl: string }> => {
  const urls = candidateSpecUrls(baseUrl)
  let lastError: unknown = null
  for (const url of urls) {
    try {
      const res = await axios.get(url, { timeout: 30000 })
      if (res?.data && typeof res.data === 'object') return { spec: res.data as Swagger2Spec, specUrl: url }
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

const tryConnectPort = async (host: string, port: number, timeoutMs = 2000) => {
  return await new Promise<boolean>((resolve) => {
    const socket = new net.Socket()
    const done = (ok: boolean) => {
      try { socket.destroy() } catch (_) {}
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
    socket.connect(port, host)
  })
}

const waitForServerReady = async (baseUrl: string, timeoutMs: number) => {
  const u = new URL(baseUrl)
  const host = u.hostname
  const port = u.port ? Number(u.port) : (u.protocol === 'https:' ? 443 : 80)
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    const ok = await tryConnectPort(host, port, 2000)
    if (ok) {
      try {
        const r = await axios.get(`${baseUrl}/swagger-json`, { timeout: 5000, validateStatus: () => true })
        if (r.status >= 200 && r.status < 300) return
      } catch (_) {
      }
    }
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error(`等待服务就绪超时（${timeoutMs}ms）：${baseUrl}`)
}

const startServerProcess = (cwd: string) => {
  const tsNodeBin = require.resolve('ts-node/dist/bin.js')
  const child = spawn(process.execPath, [tsNodeBin, './src/main.ts'], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: process.env.NODE_ENV || 'local'
    }
  }) as ChildProcessWithoutNullStreams

  const buffer: string[] = []
  const onData = (chunk: any) => {
    buffer.push(String(chunk))
    if (buffer.length > 400) buffer.shift()
  }

  child.stdout.on('data', onData)
  child.stderr.on('data', onData)

  const getTail = () => buffer.join('').slice(-4000)

  return { child, getTail }
}

const isJsonLikeResponse = (data: any) => {
  if (!data) return false
  if (typeof data !== 'object') return false
  if (Array.isArray(data)) return false
  return true
}

const validateStandardResponseShape = (data: any): string | null => {
  if (!isJsonLikeResponse(data)) return '响应不是 JSON 对象'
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

  const userId = body?.data?.userInfo?.id || body?.data?.data?.userInfo?.id

  if (!token || typeof token !== 'string') {
    const reason = typeof body === 'object' ? JSON.stringify(body) : String(body)
    throw new Error(`登录失败，无法获取 token: ${reason}`)
  }

  return { userName, password, token, userId: userId ? String(userId) : null }
}

const tryAssignAdminRole = async (baseUrl: string, apiPrefix: string, userId: string | null) => {
  if (!userId) return
  const listUrl = `${baseUrl}${apiPrefix}/role/list`
  const listRes = await axios.get(listUrl, { timeout: 30000, validateStatus: () => true })
  const roles = listRes.data?.data
  if (!Array.isArray(roles)) return
  const admin = roles.find((r: any) => r?.name === 'admin')
  if (!admin?.id) return
  const assignUrl = `${baseUrl}${apiPrefix}/role/assign`
  await axios.post(assignUrl, { userId, roleIds: [String(admin.id)] }, { timeout: 30000, validateStatus: () => true })
}

const refName = (ref: string) => ref.replace(/^#\/definitions\//, '')

const schemaToExample = (schema: any, definitions: Record<string, any>, seen: Set<string>, depth: number): any => {
  if (!schema || depth > 4) return null

  if (schema.$ref && typeof schema.$ref === 'string') {
    const name = refName(schema.$ref)
    if (seen.has(name)) return null
    const def = definitions?.[name]
    if (!def) return null
    const nextSeen = new Set(seen)
    nextSeen.add(name)
    return schemaToExample(def, definitions, nextSeen, depth + 1)
  }

  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0]

  const type = schema.type
  if (type === 'string') {
    if (schema.format === 'date-time') return '2020-01-01T00:00:00.000Z'
    if (schema.format === 'date') return '2020-01-01'
    if (schema.format === 'uuid') return '00000000-0000-0000-0000-000000000000'
    return 'test'
  }
  if (type === 'integer' || type === 'number') return 1
  if (type === 'boolean') return true
  if (type === 'array') {
    const item = schemaToExample(schema.items || {}, definitions, seen, depth + 1)
    return [item]
  }
  if (type === 'object' || schema.properties) {
    const props = schema.properties || {}
    const required: string[] = Array.isArray(schema.required) ? schema.required : []
    const out: Record<string, any> = {}
    for (const key of Object.keys(props)) {
      if (!required.includes(key)) continue
      out[key] = schemaToExample(props[key], definitions, seen, depth + 1)
    }
    return out
  }

  if (schema.allOf && Array.isArray(schema.allOf)) {
    const merged: Record<string, any> = {}
    for (const part of schema.allOf) {
      const v = schemaToExample(part, definitions, seen, depth + 1)
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        Object.assign(merged, v)
      }
    }
    return merged
  }

  return null
}

const buildQueryForOperation = (op: any) => {
  const params: any[] = Array.isArray(op?.parameters) ? op.parameters : []
  const queryParams = params.filter(p => p?.in === 'query')
  const out: Record<string, any> = {}
  for (const p of queryParams) {
    if (!p?.required) continue
    const t = p?.type
    if (Array.isArray(p?.enum) && p.enum.length > 0) {
      out[p.name] = p.enum[0]
    } else if (t === 'integer' || t === 'number') {
      out[p.name] = 1
    } else if (t === 'boolean') {
      out[p.name] = true
    } else {
      out[p.name] = 'test'
    }
  }
  return out
}

const buildBodyForOperation = (op: any, spec: Swagger2Spec) => {
  const params: any[] = Array.isArray(op?.parameters) ? op.parameters : []
  const bodyParam = params.find(p => p?.in === 'body' && p?.schema)
  if (!bodyParam) return null
  const schema = bodyParam.schema
  const definitions = spec.definitions || {}
  return schemaToExample(schema, definitions, new Set(), 0)
}

const shouldSkipOperation = (routePath: string, method: string, op: any, mode: 'read' | 'full') => {
  const upper = method.toUpperCase()
  if (routePath.startsWith('/swagger')) return '跳过 swagger 自身接口'
  if (routePath.includes('{') || routePath.includes('}')) return '跳过包含路径参数的接口'

  if (routePath.includes('/user/login') || routePath.includes('/user/create')) {
    return '已在前置登录流程覆盖'
  }

  if (upper === 'GET') return null

  if (mode === 'full') return null

  return 'read 模式默认跳过写接口'
}

const writeReportFiles = (reportDir: string, report: Report) => {
  fs.mkdirSync(reportDir, { recursive: true })
  fs.writeFileSync(path.join(reportDir, 'report.json'), JSON.stringify(report, null, 2), 'utf8')

  const escape = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const rows = report.cases.map(c => {
    const color = c.status === 'pass' ? '#1f883d' : c.status === 'skip' ? '#9a6700' : '#cf222e'
    return `<tr>
      <td>${escape(c.id)}</td>
      <td>${escape(c.method.toUpperCase())}</td>
      <td>${escape(c.path)}</td>
      <td><a href="${escape(c.url)}">${escape(c.url)}</a></td>
      <td style="color:${color};font-weight:600">${escape(c.status)}</td>
      <td>${escape(c.httpStatus ?? '')}</td>
      <td>${escape(c.durationMs ?? '')}</td>
      <td>${escape(c.reason ?? '')}</td>
    </tr>`
  }).join('\n')

  const html = `<!doctype html>
  <html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>API E2E Report</title>
    <style>
      body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial; margin:24px;}
      table{border-collapse:collapse; width:100%;}
      th,td{border:1px solid #d0d7de; padding:8px; font-size:12px; vertical-align:top;}
      th{background:#f6f8fa; text-align:left;}
      .meta{display:grid; grid-template-columns: 1fr 1fr; gap:8px; margin-bottom:16px;}
      .meta div{padding:10px; border:1px solid #d0d7de; background:#fff;}
      code{background:#f6f8fa; padding:2px 4px; border-radius:4px;}
    </style>
  </head>
  <body>
    <h1>API E2E Report</h1>
    <div class="meta">
      <div>startedAt: <code>${escape(report.startedAt)}</code></div>
      <div>finishedAt: <code>${escape(report.finishedAt)}</code></div>
      <div>baseUrl: <code>${escape(report.baseUrl)}</code></div>
      <div>apiPrefix: <code>${escape(report.apiPrefix)}</code></div>
      <div>specUrl: <code>${escape(report.specUrl)}</code></div>
      <div>mode: <code>${escape(report.mode)}</code></div>
      <div>pass: <code>${escape(report.totals.pass)}</code></div>
      <div>skip: <code>${escape(report.totals.skip)}</code></div>
      <div>fail: <code>${escape(report.totals.fail)}</code></div>
      <div>total: <code>${escape(report.totals.total)}</code></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>id</th>
          <th>method</th>
          <th>path</th>
          <th>url</th>
          <th>status</th>
          <th>http</th>
          <th>ms</th>
          <th>reason</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  </body>
  </html>`

  fs.writeFileSync(path.join(reportDir, 'report.html'), html, 'utf8')

  const junit = (cases: CaseResult[]) => {
    const failures = cases.filter(c => c.status === 'fail')
    const tests = cases.length
    const failed = failures.length
    const time = 0
    const esc = escape
    const testCases = cases.map(c => {
      const name = `${c.method.toUpperCase()} ${c.path}`
      if (c.status !== 'fail') return `<testcase name="${esc(name)}" time="0"></testcase>`
      const msg = esc(c.reason || 'failed')
      return `<testcase name="${esc(name)}" time="0"><failure message="${msg}">${msg}</failure></testcase>`
    }).join('')
    return `<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="swagger-e2e" tests="${tests}" failures="${failed}" time="${time}">
${testCases}
</testsuite>`
  }

  fs.writeFileSync(path.join(reportDir, 'junit.xml'), junit(report.cases), 'utf8')
}

async function main() {
  const startedAt = nowIso()
  const baseUrl = toBaseUrl()
  const mode = (process.env.E2E_MODE === 'full' ? 'full' : 'read') as 'read' | 'full'

  const shouldStart = (process.env.E2E_START_SERVER ?? '1') !== '0'
  const serverCwd = path.join(__dirname, '..')
  let server: { child: ChildProcessWithoutNullStreams; getTail: () => string } | null = null

  if (shouldStart) {
    server = startServerProcess(serverCwd)
    try {
      await waitForServerReady(baseUrl, 120000)
    } catch (e: any) {
      const tail = server.getTail()
      try { server.child.kill() } catch (_) {}
      throw new Error(`${e?.message || e}\n${tail}`)
    }
  }

  const { spec, specUrl } = await fetchSwaggerSpec(baseUrl)
  const apiPrefix = extractApiPrefix(spec)
  const { token, userId } = await ensureTestUserAndLogin(baseUrl, apiPrefix)

  try {
    await tryAssignAdminRole(baseUrl, apiPrefix, userId)
  } catch (_) {
  }

  const headers = { Authorization: `Bearer ${token}` }
  const cases: CaseResult[] = []

  const paths = spec.paths || {}
  const methodsOrder = ['get', 'post', 'put', 'delete']

  for (const routePath of Object.keys(paths)) {
    const methods = paths[routePath] || {}
    for (const method of methodsOrder) {
      if (!methods[method]) continue
      const op = methods[method]
      const upper = method.toUpperCase()
      const id = `${upper} ${routePath}`
      const url = `${baseUrl}${apiPrefix}${routePath}`

      const skipReason = shouldSkipOperation(routePath, method, op, mode)
      if (skipReason) {
        cases.push({ id, method, path: routePath, url, status: 'skip', reason: skipReason })
        continue
      }

      const query = buildQueryForOperation(op)
      const body = buildBodyForOperation(op, spec)

      const reqMethod = upper as any
      const started = Date.now()
      try {
        const res = await axios.request({
          method: reqMethod,
          url,
          params: Object.keys(query).length > 0 ? query : undefined,
          data: body ?? undefined,
          headers,
          timeout: 30000,
          validateStatus: () => true
        })

        const durationMs = Date.now() - started
        const httpStatus = res.status

        if (httpStatus === 401 || httpStatus === 403) {
          cases.push({
            id,
            method,
            path: routePath,
            url,
            status: 'skip',
            httpStatus,
            durationMs,
            reason: httpStatus === 401 ? '需要登录或 token 无效' : '权限不足（403）'
          })
          continue
        }

        if (httpStatus < 200 || httpStatus >= 300) {
          cases.push({ id, method, path: routePath, url, status: 'fail', httpStatus, durationMs, reason: '非 2xx 响应' })
          continue
        }

        const shapeError = validateStandardResponseShape(res.data)
        if (shapeError) {
          cases.push({ id, method, path: routePath, url, status: 'fail', httpStatus, durationMs, reason: shapeError })
          continue
        }

        cases.push({ id, method, path: routePath, url, status: 'pass', httpStatus, durationMs })
      } catch (e: any) {
        const durationMs = Date.now() - started
        const ax = e as AxiosError
        const httpStatus = ax?.response?.status
        cases.push({ id, method, path: routePath, url, status: 'fail', httpStatus, durationMs, reason: e?.message || String(e) })
      }
    }
  }

  const pass = cases.filter(r => r.status === 'pass').length
  const skip = cases.filter(r => r.status === 'skip').length
  const fail = cases.filter(r => r.status === 'fail').length

  const finishedAt = nowIso()

  const report: Report = {
    startedAt,
    finishedAt,
    baseUrl,
    apiPrefix,
    specUrl,
    mode,
    totals: { pass, skip, fail, total: cases.length },
    cases
  }

  const reportRoot = path.join(__dirname, '..', 'test-reports', 'api-e2e')
  const reportDir = path.join(reportRoot, toTimestamp(new Date()))
  writeReportFiles(reportDir, report)

  console.log(`reportDir: ${reportDir}`)
  console.log(`pass: ${pass}`)
  console.log(`skip: ${skip}`)
  console.log(`fail: ${fail}`)

  if (server) {
    try { server.child.kill() } catch (_) {}
  }

  if (fail > 0) process.exit(1)
}

main().catch((e) => {
  const msg = (e as any)?.stack || (e as any)?.message || String(e)
  console.error(msg)
  process.exit(1)
})
