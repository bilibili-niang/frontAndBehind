/**
 * Vercel Serverless Function - API代理
 * 将前端的/api/*请求代理到后端HTTP服务器
 * 解决HTTPS前端请求HTTP后端的Mixed Content问题
 */

const { createProxyMiddleware } = require('http-proxy-middleware')

module.exports = (req, res) => {
  // 目标后端地址
  const target = "http://103.236.97.253:30033";

  // 创建代理中间件
  const proxy = createProxyMiddleware({
    target,
    changeOrigin: true,
    // 路径重写：去掉/api前缀
    pathRewrite: {
      '^/api': '/api'
    },
    // 超时设置
    timeout: 30000,
    proxyTimeout: 30000,
    // 日志
    logLevel: 'debug',
    // 错误处理
    onError: (err, req, res) => {
      console.error('Proxy error:', err)
      res.status(500).json({
        code: 500,
        success: false,
        msg: '代理请求失败',
        data: '哦吼'
      })
    },
    // 代理请求前处理
    onProxyReq: (proxyReq, req, res) => {
      console.log(`[Proxy] ${req.method} ${req.url} -> ${target}${req.url}`)
    },
    // 代理响应处理
    onProxyRes: (proxyRes, req, res) => {
      // 添加CORS头
      proxyRes.headers['Access-Control-Allow-Origin'] = '*'
      proxyRes.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS'
      proxyRes.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, Blade-Auth'
    }
  })

  // 执行代理（v2 需要第三个参数 next）
  proxy(req, res, () => {})
}
