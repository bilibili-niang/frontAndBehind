/** 查 UAPI provider id（供 PUT 更新接口用） */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
await import('@/config/db')
const CronConfigRepository = (await import('../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository')).default
const repo = new CronConfigRepository()
const providers = await repo.getJson<any[]>('pan_crawl_search_providers', [])
for (const p of providers) {
  if (p.type === 'uapi') console.log(`UAPI id=${p.id} name=${p.name} isEnabled=${p.isEnabled}`)
}
process.exit(0)
