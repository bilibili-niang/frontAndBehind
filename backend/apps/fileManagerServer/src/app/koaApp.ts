import Koa from 'koa'
import bodyParser from 'koa-bodyparser'
import multer from '@koa/multer'
import koaRouter from '../router'
import { appConfigService } from '../services/appConfigService'

function safeJson(value: unknown, maxLen: number = 4000): string | undefined {
  if (value === undefined) return undefined
  try {
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    return text.length > maxLen ? `${text.slice(0, maxLen)}...[truncated]` : text
  } catch {
    return String(value)
  }
}

const SWAGGER_UI_HTML = `<!DOCTYPE html>
<html>
<head>
  <title>API Documentation</title>
  <link rel="stylesheet" type="text/css" href="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui.css" />
  <style>
    body { margin: 0; padding: 0; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-bundle.js"></script>
  <script src="https://unpkg.com/swagger-ui-dist@5.9.0/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: "/swagger-json",
        dom_id: '#swagger-ui',
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        layout: "StandaloneLayout"
      });
    };
  </script>
</body>
</html>`

export function createKoaApp() {
  const app = new Koa()
  const singleFileUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 }
  }).single('file')
  const chunkFileUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 }
  }).single('chunk')

  app.use(async (ctx, next) => {
    if (ctx.path === '/' || ctx.path === '/docs') {
      ctx.type = 'html'
      ctx.body = SWAGGER_UI_HTML
      return
    }
    if (ctx.path === '/swagger-json') {
      ctx.path = '/api/swagger-json'
    }
    await next()
  })

  app.use(async (ctx, next) => {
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

  app.use(bodyParser({ enableTypes: ['json'], jsonLimit: '10mb' }))

  app.use(async (ctx, next) => {
    if (ctx.method === 'POST' && ctx.path === '/api/file-share/upload/chunk') {
      await chunkFileUpload(ctx, next)
      return
    }
    if (ctx.method === 'POST' && ctx.path === '/api/file-share/upload') {
      await singleFileUpload(ctx, next)
      return
    }
    await next()
  })

  app.use(async (ctx, next) => {
    let capturedError: any = null

    try {
      await next()
    } catch (error: any) {
      capturedError = error
      console.error('[Koa Error]', error?.message || String(error))
      ctx.status = Number(error?.status || 500)
      ctx.body = { success: false, error: error?.message || 'Internal Server Error' }
    } finally {
      if (ctx.status >= 400) {
        try {
          await appConfigService.addDevErrorLog({
            url: ctx.url,
            method: ctx.method,
            request_params: safeJson(ctx.query),
            request_body: safeJson((ctx.request as any)?.body),
            response_status: Number(ctx.status),
            response_body: safeJson(ctx.body),
            error_message: capturedError?.message ? String(capturedError.message) : undefined
          })
        } catch (logError: any) {
          console.error('[Koa ErrorLog] 写入 dev_error_logs 失败:', logError?.message || String(logError))
        }
      }
    }
  })

  app.use(async (ctx, next) => {
    if (ctx.path === '/api/health' && ctx.method === 'GET') {
      ctx.body = { success: true, status: 'ok', timestamp: new Date().toISOString() }
      return
    }
    await next()
  })

  app.use(koaRouter.routes())
  app.use(koaRouter.allowedMethods())

  return app
}
