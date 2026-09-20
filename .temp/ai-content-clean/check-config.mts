import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
req('dotenv').config({ path: '.env.development' })
const { default: db } = await import('../../backend/apps/crossPlatformBackend/src/config/db.js')
const rows: any[] = await db.models.CronConfig.findAll({ attributes: ['configKey', 'configValue'] })
for (const r of rows) {
  const v = String((r as any).configValue ?? '')
  console.log(String((r as any).configKey), '=', v.length > 100 ? v.slice(0, 100) + '...' : v)
}
process.exit(0)
