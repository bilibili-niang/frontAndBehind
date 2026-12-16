/**
 * Vercel Serverless Function - API代理
 * 将前端的/api/*请求代理到后端HTTP服务器
 * 解决HTTPS前端请求HTTP后端的Mixed Content问题
 * 使用 Node.js 原生 http 模块，无需第三方依赖
 */

const http = require('http')
const https = require('https')
const { URL } = require('url')

const BACKEND_TARGET = process.env.BACKEND_TARGET || 'https://play.fight4beauty.com'

const getErrorDetail = (err) => ({
  code: err.code || null,
  message: err.message || String(err),
  address: err.address || null,
  port: err.port || null,
})

module.exports = (req, res) => {
  const requestUrl = new URL(req.url, 'http://localhost')
  const diagnostic = requestUrl.searchParams.get('diagnostic') === '1'
  const startedAt = Date.now()
  const requestId = req.headers['x-vercel-id'] || null
  const rewrittenPath = requestUrl.searchParams.get('path')

  if (rewrittenPath !== null) {
    requestUrl.searchParams.delete('path')
  }

  const targetPath = diagnostic
    ? '/api/share/list?current=1&size=1'
    : rewrittenPath
      ? `/api/${rewrittenPath.replace(/^\/+/, '')}${requestUrl.search}`
      : req.url
  const backendUrl = new URL(targetPath, BACKEND_TARGET)

  console.info('[Vercel API Proxy] incoming request', {
    requestId,
    method: req.method,
    originalUrl: req.url,
    targetUrl: backendUrl.href,
    diagnostic,
  })

  // CORS 预检
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Blade-Auth')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.writeHead(204)
    return res.end()
  }

  // 收集请求体
  const chunks = []
  req.on('data', (chunk) => chunks.push(chunk))
  req.on('end', () => {
    const body = Buffer.concat(chunks)

    // 转发请求头（去掉 host 用后端的）
    const headers = { ...req.headers }
    delete headers.host

    const client = backendUrl.protocol === 'https:' ? https : http
    const proxyReq = client.request(
      backendUrl.href,
      {
        method: diagnostic ? 'GET' : req.method,
        headers,
        timeout: 30000,
      },
      (proxyRes) => {
        const durationMs = Date.now() - startedAt
        console.info('[Vercel API Proxy] backend response', {
          requestId,
          targetUrl: backendUrl.href,
          statusCode: proxyRes.statusCode,
          durationMs,
          diagnostic,
        })

        if (diagnostic) {
          proxyRes.resume()
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
          return res.end(JSON.stringify({
            success: true,
            data: {
              backendTarget: BACKEND_TARGET,
              targetPath,
              statusCode: proxyRes.statusCode || null,
              durationMs,
              requestId,
            },
          }))
        }

        // CORS 响应头
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Blade-Auth')

        // 复制后端响应头
        for (const [key, value] of Object.entries(proxyRes.headers)) {
          if (!['access-control-allow-origin', 'access-control-allow-methods', 'access-control-allow-headers'].includes(key.toLowerCase())) {
            res.setHeader(key, value)
          }
        }

        res.writeHead(proxyRes.statusCode)
        proxyRes.pipe(res)
      }
    )

    proxyReq.on('error', (err) => {
      const error = getErrorDetail(err)
      console.error('[Vercel API Proxy] backend request failed', {
        requestId,
        targetUrl: backendUrl.href,
        durationMs: Date.now() - startedAt,
        diagnostic,
        error,
      })
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({
          code: 500,
          success: false,
          msg: '代理请求失败',
          data: diagnostic ? { backendTarget: BACKEND_TARGET, targetPath, requestId, error } : null,
        }))
      }
    })

    proxyReq.on('timeout', () => {
      const error = { code: 'ETIMEDOUT', message: '代理请求超时' }
      console.error('[Vercel API Proxy] backend request timeout', {
        requestId,
        targetUrl: backendUrl.href,
        durationMs: Date.now() - startedAt,
        diagnostic,
        error,
      })
      proxyReq.destroy()
      if (!res.headersSent) {
        res.writeHead(504, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({
          code: 504,
          success: false,
          msg: '代理请求超时',
          data: diagnostic ? { backendTarget: BACKEND_TARGET, targetPath, requestId, error } : null,
        }))
      }
    })

    // 转发请求体
    if (!diagnostic && body.length > 0) {
      proxyReq.write(body)
    }
    proxyReq.end()
  })
}
