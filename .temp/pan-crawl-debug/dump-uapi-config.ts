import path from 'node:path'
import { createRequire } from 'node:module'
const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })
async function main() {
  const c = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [r] = await c.query(
    `SELECT configValue FROM cron_config WHERE configKey='pan_crawl_search_providers' LIMIT 1`
  ) as any[]
  const ps = JSON.parse(r[0].configValue || '[]')
  const u = ps.find((p: any) => p.type === 'uapi')
  console.log(JSON.stringify(u, null, 2))
  await c.end()
}
void main()
