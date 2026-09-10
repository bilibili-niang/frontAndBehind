/**
 * S2.5b 路由装载静态验证：不起 main.ts（bootstrap 有爬取副作用），只装载 router 模块，
 * 断言新路由真实挂进 koa router stack。
 *
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/verify-routes-0910.mts
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
backendRequire('dotenv').config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })

const shareRouter = (await import('../../backend/apps/crossPlatformBackend/src/router/share')).default
const cronRouter = (await import('../../backend/apps/crossPlatformBackend/src/router/cron')).default

const collect = (r: any) => (r?.stack || []).map((l: any) => `${l.methods?.join(',')} ${l.path}`)

const shareRoutes = collect(shareRouter)
const cronRoutes = collect(cronRouter)

let failed = 0
const assert = (cond: boolean, label: string, detail?: string) => {
  console.log(`${cond ? '✅' : '❌'} ${label}${detail ? ` | ${detail}` : ''}`)
  if (!cond) failed++
}

assert(shareRoutes.some(p => p.includes('/api/admin/share-health/latest') && p.startsWith('GET')), 'GET /api/admin/share-health/latest 已挂载')
assert(shareRoutes.some(p => p.includes('/api/admin/share-health/snapshots') && p.startsWith('GET')), 'GET /api/admin/share-health/snapshots 已挂载')
assert(cronRoutes.some(p => p.includes('/api/cron/alert-config') && p.startsWith('GET')), 'GET /api/cron/alert-config 已挂载')
assert(cronRoutes.some(p => p.includes('/api/cron/alert-config') && p.startsWith('PUT')), 'PUT /api/cron/alert-config 已挂载')

console.log('\nshare router 全部路由:')
shareRoutes.forEach(p => console.log(' ', p))
console.log('cron router 全部路由:')
cronRoutes.forEach(p => console.log(' ', p))

process.exit(failed === 0 ? 0 : 1)
