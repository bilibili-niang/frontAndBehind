/**
 * HTTP 层 helpers（方案 §2 表格第 8 行 / §3 helpers/http.ts）
 *
 * - buildApp()：ensureTestEnv 之后动态 import src/app/index 的默认导出（Koa 实例），
 *   配 supertest 用 app.callback() 打请求，不监听端口。
 *   动态 import 保证「env 注入先于一切 src 加载」的时序（db.ts:53 env 优先）。
 *   app/index.ts 不引 config/db，静态端点/404 用例无需 DB；WS 网关只在 main.ts 挂载，天然不启动。
 * - loginAdmin()：真实 POST /api/user/login（admin/123456，来自测试库最小 seed）取 token，进程内缓存复用。
 * - authHeader(token)：双 Token 形态（Authorization: Bearer JWT + Blade-Auth: JWT，主校验为后者）。
 *
 * 注意：http 层启用 no-network 守卫时必须传 { allowLocal: true }，否则 supertest 自身的
 * 本地回环请求会被拦截（守卫默认只拦外网，见 helpers/no-network.ts）。
 */
import type Koa from 'koa'
import request from 'supertest'
import { ensureTestEnv } from '../setup/test-env'

/** app 缓存：一个测试进程只构建一次 Koa 实例 */
let appRef: Koa | null = null

/** admin token 缓存：登录一次，全进程复用 */
let adminTokenCache: string | null = null

/**
 * 构建 Koa 应用实例（幂等）。
 * 首次调用会触发 ensureTestEnv（建测试库 + sync + seed admin）。
 */
export async function buildApp(): Promise<Koa> {
  await ensureTestEnv()
  if (!appRef) {
    const appModule = await import('../../../apps/crossPlatformBackend/src/app/index')
    appRef = appModule.default as Koa
  }
  return appRef
}

/**
 * 真实登录 admin（账号来自 setup/test-env.ts 的最小 seed），返回 JWT。
 * 响应契约 { code, success, msg, data:{ token, ... } }，登录失败立即抛错（不做静默兜底）。
 */
export async function loginAdmin(): Promise<string> {
  if (adminTokenCache) {
    return adminTokenCache
  }
  const app = await buildApp()
  const res = await request(app.callback())
    .post('/api/user/login')
    .set('Accept', 'application/json')
    .send({ account: 'admin', password: '123456' })

  const body = res.body as { success?: boolean; msg?: string; data?: { token?: string } }
  if (res.status !== 200 || !body?.success || !body?.data?.token) {
    throw new Error(
      `[helpers/http] loginAdmin 失败：HTTP ${res.status} ${JSON.stringify(body ?? res.text)}`
    )
  }
  adminTokenCache = body.data.token
  return adminTokenCache
}

/**
 * 双 Token 鉴权头（对齐 apps/admin/src/api/request.ts 自动注入形态）：
 * Authorization: Bearer <JWT>（兼容老 Basic）+ Blade-Auth: <JWT>（主校验）。
 */
export function authHeader(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'Blade-Auth': token
  }
}

/** 便捷组合：登录并返回鉴权头（供 http 层一行拿齐） */
export async function adminAuthHeaders(): Promise<Record<string, string>> {
  return authHeader(await loginAdmin())
}
