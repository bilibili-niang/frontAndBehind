/**
 * 对表：DB NOW() vs app_log 最新 createdAt（时区坑排查，memory: 服务器 MySQL UTC-8）
 */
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
  const [n] = await c.query('SELECT NOW() as now') as any[]
  const [m] = await c.query('SELECT createdAt FROM app_log ORDER BY createdAt DESC LIMIT 1') as any[]
  console.log('DB NOW():', n[0].now, '| app_log 最新:', m[0].createdAt)
  await c.end()
}

void main()
