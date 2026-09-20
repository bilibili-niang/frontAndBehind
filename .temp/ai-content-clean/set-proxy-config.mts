/**
 * T1 领域 API 反代配置写入 cron_config（本地 + 远程各跑一次）。
 * googlebooks_config / rawg_config 只写 host（key 后续有再补 googlebooks_config.apiKey）。
 *
 * 用法（backend/apps/crossPlatformBackend 目录下）：
 *   NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/set-proxy-config.mts   # 本地
 *   NODE_ENV=production DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303 ../../node_modules/.bin/tsx ...         # 远程（服务器宿主，见 run-remote-apply.py 连接参数）
 */
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = requireFromApp('dotenv') as typeof import('dotenv')
dotenv.config({ path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development' })

const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const CronConfigRepository = (
  await import('../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository.js')
).default

const repo = new CronConfigRepository()
await repo.setJson('bangumi_config', { host: 'https://bgm.fight4beauty.com' })
await repo.setJson('googlebooks_config', { host: 'https://gbooks.fight4beauty.com', apiKey: 'AIzaSyCbQFWOomLBNKnECtX65tXkHZVzKNe_-90' })
await repo.setJson('rawg_config', { host: 'https://rawg.fight4beauty.com', apiKey: 'a7a9f048f544432895472a95bd6f7b70' })

const gb = await repo.getJson('googlebooks_config', {})
const rg = await repo.getJson('rawg_config', {})
console.log('googlebooks_config =', JSON.stringify(gb))
console.log('rawg_config =', JSON.stringify(rg))

process.exit(0)
process.exit(0)
