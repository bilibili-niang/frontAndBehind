import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env') })
await import('@/config/db')
const { alertService } = await import('../../backend/apps/crossPlatformBackend/src/service/Cron/AlertService')
const cfg = await alertService.getAlertConfig()
console.log('当前 alert_config:', JSON.stringify(cfg))
process.exit(0)
