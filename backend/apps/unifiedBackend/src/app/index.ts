import Koa from 'koa'
import koaBody from 'koa-body'
import bodyParser from 'koa-bodyparser'
import onError from 'koa-onerror'
import path from 'path'

// 这里我们将创建一个统一的 Koa 应用
// 由于两个项目有各自的入口和配置，我们先创建一个基础框架
// 后续可以根据需要引入两个项目的路由

export function createUnifiedApp() {
  const app = new Koa()

  // 错误处理配置
  onError(app, {
    json: function (err, ctx) {
      ctx.status = err.status || 500
      ctx.body = {
        code: ctx.status,
        success: false,
        msg: err.message || 'Internal Server Error'
      }
    }
  })

  // 中间件链
  app
    // 日志中间件
    .use(async (ctx, next) => {
      const start = Date.now()
      await next()
      const ms = Date.now() - start
      console.log(`${ctx.method} ${ctx.url} - ${ms}ms`)
    })
    // CORS 配置
    .use(async (ctx, next) => {
      ctx.set('Access-Control-Allow-Origin', '*')
      ctx.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Blade-Auth')
      ctx.set('Access-Control-Expose-Headers', 'Content-Type, Authorization, Blade-Auth')
      ctx.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      if (ctx.method === 'OPTIONS') {
        ctx.status = 204
        return
      }
      await next()
    })
    // 请求体解析
    .use(koaBody({
      multipart: true,
      formidable: {
        uploadDir: path.join(__dirname, '../../upload'),
        keepExtensions: true
      }
    }))
    .use(bodyParser({ enableTypes: ['json'], jsonLimit: '10mb' }))
    // 健康检查
    .use(async (ctx, next) => {
      if (ctx.path === '/health' && ctx.method === 'GET') {
        ctx.body = { success: true, status: 'ok', timestamp: new Date().toISOString() }
        return
      }
      await next()
    })
    // 404 处理
    .use((ctx) => {
      ctx.status = 404
      ctx.body = {
        code: 404,
        success: false,
        msg: 'Not Found'
      }
    })

  return app
}
