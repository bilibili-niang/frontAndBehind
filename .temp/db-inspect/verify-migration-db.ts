import path from 'node:path'
import { createRequire } from 'node:module'

const backendRequire = createRequire(path.resolve(__dirname, '..', '..', 'backend', 'package.json'))
const mysql = backendRequire('mysql2/promise')
const dotenv = backendRequire('dotenv')
dotenv.config({ path: path.resolve(__dirname, '..', '..', 'backend', 'apps', 'crossPlatformBackend', '.env.development') })

async function main() {
  const db = await mysql.createConnection({
    host: process.env.DATABASE_HOST,
    port: Number(process.env.DATABASE_PORT),
    user: process.env.USER_NAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME
  })
  const [rows] = await db.query(
    `SELECT title, platform, url, source, linkStatus, linkCheckReason, taskId,
            JSON_EXTRACT(tmdbMeta, '$.tmdbId') AS tmdbId,
            JSON_EXTRACT(tmdbMeta, '$.title') AS tmdbTitle,
            JSON_EXTRACT(tmdbMeta, '$.notFound') AS notFound
     FROM share
     WHERE searchQuery LIKE '%漫长的季节%' AND deletedAt IS NULL
     ORDER BY updatedAt DESC LIMIT 10`
  ) as any[]
  console.log(JSON.stringify(rows, null, 2))
  await db.end()
}
void main()
