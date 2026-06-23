/**
 * Vercel Serverless Function - API代理
 * 将前端的/api/*请求代理到后端HTTP服务器
 * 解决HTTPS前端请求HTTP后端的Mixed Content问题
 * 使用 Node.js 原生 http 模块，无需第三方依赖
 */

const http = require('http')
const { URL } = require('url')

const BACKEND_TARGET = 'http://103.236.97.253:30033'

module.exports = (req, res) => {
  // CORS 预检
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Blade-Auth')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.writeHead(204)
    return res.end()
  }

  // 构建后端 URL
  const backendUrl = new URL(req.url, BACKEND_TARGET)

  // 收集请求体
  const chunks = []
  req.on('data', (chunk) => chunks.push(chunk))
  req.on('end', () => {
    const body = Buffer.concat(chunks)

    // 转发请求头（去掉 host 用后端的）
    const headers = { ...req.headers }
    delete headers.host

    const proxyReq = http.request(
      backendUrl.href,
      {
        method: req.method,
        headers,
        timeout: 30000,
      },
      (proxyRes) => {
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
      console.error('[Proxy Error]', err.message)
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          code: 500,
          success: false,
          msg: '代理请求失败: ' + err.message,
          data: null,
        }))
      }
    })

    proxyReq.on('timeout', () => {
      proxyReq.destroy()
      if (!res.headersSent) {
        res.writeHead(504, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          code: 504,
          success: false,
          msg: '代理请求超时',
          data: null,
        }))
      }
    })

    // 转发请求体
    if (body.length > 0) {
      proxyReq.write(body)
    }
    proxyReq.end()
  })
}
