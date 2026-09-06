// 直接查 TMDB tv 281392 海报路径，与库内对比
import https from 'node:https'
import { createRequire } from 'node:module'
const require = createRequire('R:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
const mysql = require('mysql2/promise')
require('dotenv').config({ path: 'R:/frontAndBehind/backend/apps/crossPlatformBackend/.env' })
const conn = await mysql.createConnection({ host: process.env.DATABASE_HOST, port: Number(process.env.DATABASE_PORT), user: process.env.USER_NAME, password: process.env.DATABASE_PASSWORD, database: process.env.DATABASE_NAME })
const [cfgRows] = await conn.query(`SELECT configValue FROM cron_config WHERE configKey='tmdb_config'`)
const cfg = JSON.parse(cfgRows[0].configValue)
const get = (path) => new Promise((resolve, reject) => {
  https.get({ host: cfg.fixedIp || 'api.themoviedb.org', path, servername: 'api.themoviedb.org', headers: { host: 'api.themoviedb.org', authorization: 'Bearer ' + cfg.accessToken }, timeout: 15000 }, res => {
    let b = ''; res.on('data', c => b += c); res.on('end', () => resolve(JSON.parse(b)))
  }).on('error', reject)
})
const detail = await get('/3/tv/281392?language=zh-CN')
console.log('TMDB name:', detail.name, '| poster:', detail.poster_path)
const [rows] = await conn.query(`SELECT JSON_EXTRACT(tmdbMeta,'$.posterPath') p FROM share WHERE id='903c6915a94848eba4f0ba6fad396ace'`)
console.log('DB poster:', rows[0].p)
await conn.end()
